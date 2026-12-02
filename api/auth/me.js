import { getUser, json, requireMethod } from "../_lib/auth.js";
export default async function handler(req, res) {
  if (!requireMethod(req, res, "GET")) return;
  try { return json(res, 200, { user: await getUser(req) }); }
  catch { return json(res, 200, { user: null }); }
}
