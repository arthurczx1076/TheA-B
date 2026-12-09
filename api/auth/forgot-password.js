import { createHash, randomBytes } from 'node:crypto';
import { users, getDb } from '../_lib/db.js';
import { allow, fail, HttpError, readJson, send } from '../_lib/http.js';

const hashToken = token => createHash('sha256').update(token).digest('hex');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function appBaseUrl(req) {
  const configured = process.env.APP_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (configured) return /^https?:\/\//i.test(configured) ? configured.replace(/\/$/, '') : `https://${configured}`;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (!host || /[\s/\\]/.test(host)) throw new HttpError(500, 'Não foi possível identificar o endereço do site. Configure APP_URL na Vercel.');
  return `${req.headers['x-forwarded-proto'] === 'http' ? 'http' : 'https'}://${host}`;
}

export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  try {
    const body = await readJson(req, 5_000);
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 120) throw new HttpError(400, 'Digite um e-mail válido.');

    // Resposta idêntica para contas existentes e inexistentes, evitando revelar usuários cadastrados.
    const user = await (await users()).findOne({ email });
    if (user) {
      const apiKey = process.env.RESEND_API_KEY;
      const from = process.env.RESEND_FROM_EMAIL;
      if (!apiKey || !from) throw new Error('RESEND_API_KEY ou RESEND_FROM_EMAIL não configurada.');

      const token = randomBytes(32).toString('base64url');
      const tokenHash = hashToken(token);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      const db = await getDb();
      const tokens = db.collection('passwordResetTokens');
      await tokens.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      await tokens.createIndex({ tokenHash: 1 }, { unique: true });
      await tokens.deleteMany({ userId: user._id });
      await tokens.insertOne({ tokenHash, userId: user._id, email, expiresAt, createdAt: new Date() });

      const resetUrl = `${appBaseUrl(req)}/?reset=${encodeURIComponent(token)}`;
      const safeName = String(user.name || '');
      const escapedName = safeName.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from,
          to: [email],
          subject: 'Recuperação de senha — The History A&B',
          html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#292238;line-height:1.6"><h2>Olá${escapedName ? `, ${escapedName}` : ''}!</h2><p>Recebemos uma solicitação para redefinir a senha da sua conta no The History A&amp;B.</p><p><a href="${resetUrl}" style="display:inline-block;background:#7052d5;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px">Criar nova senha</a></p><p>Este link expira em 30 minutos e só pode ser usado uma vez.</p><p>Se você não solicitou esta alteração, ignore este e-mail. Sua senha atual continuará funcionando.</p></div>`,
          text: `Acesse este link para criar uma nova senha (válido por 30 minutos): ${resetUrl}\nSe você não solicitou, ignore este e-mail.`
        })
      });
      if (!response.ok) {
        const details = await response.text();
        console.error('Resend error:', response.status, details);
        throw new Error('O serviço de e-mail não conseguiu enviar a mensagem. Confira o domínio remetente no Resend.');
      }
    }

    send(res, 200, { message: 'Se o e-mail estiver cadastrado, você receberá um link de recuperação.' });
  } catch (e) { fail(res, e); }
}
