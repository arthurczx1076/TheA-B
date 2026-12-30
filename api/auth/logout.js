import { clearCookie } from '../_lib/auth.js';
import { allow, send } from '../_lib/http.js';

export default function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  send(res, 200, { ok: true }, { 'Set-Cookie': clearCookie() });
}
