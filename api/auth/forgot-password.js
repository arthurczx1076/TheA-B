import { createHmac, randomInt } from 'node:crypto';
import { users, getDb } from '../_lib/db.js';
import { allow, fail, HttpError, readJson, send } from '../_lib/http.js';

const hashCode = (email, code) => { const secret = process.env.AUTH_SECRET; if (!secret) throw new Error('AUTH_SECRET não está configurada.'); return createHmac('sha256', secret).update(`${email}:${code}`).digest('hex'); };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  try {
    const body = await readJson(req, 5_000);
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!EMAIL_RE.test(email) || email.length > 120) throw new HttpError(400, 'Digite um e-mail válido.');

    // Resposta genérica para não revelar se o e-mail possui uma conta.
    const user = await (await users()).findOne({ email });
    if (user) {
      const apiKey = process.env.BREVO_API_KEY;
      const from = process.env.BREVO_FROM_EMAIL;
      if (!apiKey || !from) throw new Error('Configure BREVO_API_KEY e BREVO_FROM_EMAIL nas variáveis da Vercel.');

      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      const db = await getDb();
      const codes = db.collection('passwordResetCodes');
      await codes.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      await codes.createIndex({ email: 1 }, { unique: true });
      await codes.updateOne(
        { email },
        { $set: { userId: user._id, codeHash: hashCode(email, code), expiresAt, attempts: 0, createdAt: new Date() } },
        { upsert: true }
      );

      const safeName = String(user.name || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': apiKey, 'Content-Type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { email: from, name: 'The History A&B' },
          to: [{ email }],
          subject: 'Seu código de recuperação — The History A&B',
          htmlContent: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#292238;line-height:1.6"><h2>Olá${safeName ? `, ${safeName}` : ''}!</h2><p>Use o código abaixo para criar uma nova senha no The History A&amp;B:</p><div style="font-size:32px;letter-spacing:8px;font-weight:bold;padding:18px;background:#f2edff;border-radius:10px;text-align:center;color:#4b348a">${code}</div><p>O código expira em 10 minutos e só pode ser usado uma vez.</p><p>Se você não solicitou a recuperação, ignore este e-mail. Sua senha atual continuará funcionando.</p></div>`,
          textContent: `Seu código de recuperação do The History A&B é: ${code}. Ele expira em 10 minutos e só pode ser usado uma vez. Se você não solicitou, ignore este e-mail.`
        })
      });
      if (!response.ok) {
        const details = await response.text();
        console.error('Brevo error:', response.status, details);
        await codes.deleteOne({ email });
        throw new Error('O serviço de e-mail não conseguiu enviar o código. Confira o remetente autorizado na Brevo.');
      }
    }

    send(res, 200, { message: 'Se o e-mail estiver cadastrado, você receberá um código de 6 dígitos.' });
  } catch (e) { fail(res, e); }
}
