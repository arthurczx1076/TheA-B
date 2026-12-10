import { publicUser, sessionCookie, verifyPassword } from '../_lib/auth.js';
import { users } from '../_lib/db.js';
import { allow, fail, HttpError, readJson, send } from '../_lib/http.js';

const MAX_FAILS = 8;
const LOCK_MS = 10 * 60 * 1000;
// Hash falso só para gastar o mesmo tempo quando o e-mail não existe.
const DUMMY = 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  try {
    const body = await readJson(req, 20_000);
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const col = await users();
    const user = await col.findOne({ email });
    if (user?.lockedUntil && user.lockedUntil > Date.now()) throw new HttpError(429, 'Muitas tentativas. Aguarde alguns minutos e tente de novo.');
    const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY);
    if (!user || !ok) {
      if (user) {
        const fails = (user.failedLogins ?? 0) + 1;
        await col.updateOne({ _id: user._id }, { $set: fails >= MAX_FAILS ? { failedLogins: 0, lockedUntil: Date.now() + LOCK_MS } : { failedLogins: fails } });
      }
      throw new HttpError(401, 'E-mail ou senha incorretos.');
    }
    if (user.failedLogins || user.lockedUntil) await col.updateOne({ _id: user._id }, { $set: { failedLogins: 0, lockedUntil: 0 } });
    send(res, 200, { user: publicUser(user) }, { 'Set-Cookie': sessionCookie(user._id) });
  } catch (e) { fail(res, e); }
}
