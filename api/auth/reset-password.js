import { createHash } from 'node:crypto';
import { hashPassword } from '../_lib/auth.js';
import { getDb, users } from '../_lib/db.js';
import { allow, fail, HttpError, readJson, send } from '../_lib/http.js';

const hashToken = token => createHash('sha256').update(token).digest('hex');

export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  try {
    const body = await readJson(req, 5_000);
    const token = String(body.token ?? '');
    const password = String(body.password ?? '');
    if (!/^[A-Za-z0-9_-]{40,100}$/.test(token)) throw new HttpError(400, 'Link de recuperação inválido ou expirado. Solicite outro.');
    if (password.length < 8 || password.length > 200) throw new HttpError(400, 'A nova senha precisa ter entre 8 e 200 caracteres.');

    const db = await getDb();
    const tokens = db.collection('passwordResetTokens');
    const reset = await tokens.findOneAndDelete({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } });
    const record = reset?.value ?? reset;
    if (!record) throw new HttpError(400, 'Link de recuperação inválido ou expirado. Solicite outro.');

    const result = await (await users()).updateOne(
      { _id: record.userId, email: record.email },
      { $set: { passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: 0, passwordChangedAt: new Date().toISOString() } }
    );
    if (!result.matchedCount) throw new HttpError(400, 'Não foi possível localizar a conta. Solicite um novo link.');
    await tokens.deleteMany({ userId: record.userId });
    send(res, 200, { message: 'Senha alterada com sucesso. Você já pode entrar com a nova senha.' });
  } catch (e) { fail(res, e); }
}
