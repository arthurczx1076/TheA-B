import { createHmac } from 'node:crypto';
import { hashPassword } from '../_lib/auth.js';
import { getDb, users } from '../_lib/db.js';
import { allow, fail, HttpError, readJson, send } from '../_lib/http.js';

const hashCode = (email, code) => { const secret = process.env.AUTH_SECRET; if (!secret) throw new Error('AUTH_SECRET não está configurada.'); return createHmac('sha256', secret).update(`${email}:${code}`).digest('hex'); };

export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  try {
    const body = await readJson(req, 5_000);
    const email = String(body.email ?? '').trim().toLowerCase();
    const code = String(body.code ?? '').trim();
    const password = String(body.password ?? '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) throw new HttpError(400, 'Digite um e-mail válido.');
    if (!/^\d{6}$/.test(code)) throw new HttpError(400, 'Digite o código de 6 dígitos enviado por e-mail.');
    if (password.length < 8 || password.length > 200) throw new HttpError(400, 'A nova senha precisa ter entre 8 e 200 caracteres.');

    const db = await getDb();
    const codes = db.collection('passwordResetCodes');
    const record = await codes.findOne({ email });
    if (!record || record.expiresAt <= new Date()) {
      if (record) await codes.deleteOne({ _id: record._id });
      throw new HttpError(400, 'Código inválido ou expirado. Solicite um novo código.');
    }
    if (record.attempts >= 5) {
      await codes.deleteOne({ _id: record._id });
      throw new HttpError(429, 'Limite de tentativas atingido. Solicite um novo código.');
    }
    if (record.codeHash !== hashCode(email, code)) {
      await codes.updateOne({ _id: record._id }, { $inc: { attempts: 1 } });
      throw new HttpError(400, 'Código incorreto. Confira o e-mail e tente novamente.');
    }

    // Consome o código antes de alterar a senha: ele não pode ser reutilizado.
    const consumed = await codes.deleteOne({ _id: record._id, codeHash: hashCode(email, code), expiresAt: { $gt: new Date() } });
    if (!consumed.deletedCount) throw new HttpError(400, 'Código inválido ou expirado. Solicite um novo código.');

    const result = await (await users()).updateOne(
      { _id: record.userId, email },
      { $set: { passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: 0, passwordChangedAt: new Date().toISOString() } }
    );
    if (!result.matchedCount) throw new HttpError(400, 'Não foi possível localizar a conta. Solicite um novo código.');
    send(res, 200, { message: 'Senha alterada com sucesso. Você já pode entrar com a nova senha.' });
  } catch (e) { fail(res, e); }
}
