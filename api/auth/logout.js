import { clearSession, json, requireMethod } from "../_lib/auth.js";
export default async function handler(req, res) {
  if (!requireMethod(req, res, "POST")) return;
  clearSession(res);
  return json(res, 200, { ok: true });
}
