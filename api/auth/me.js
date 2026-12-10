import { currentUser } from '../_lib/auth.js';
import { allow, fail, send } from '../_lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res, ['GET'])) return;
  try { send(res, 200, { user: await currentUser(req) }); } catch (e) { fail(res, e); }
}
