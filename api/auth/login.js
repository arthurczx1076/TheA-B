import { getDb } from "../_lib/db.js";
import { verifyPassword, setSession, json, requireMethod } from "../_lib/auth.js";

export default async function handler(req, res) {
  if (!requireMethod(req, res, "POST")) return;
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const user = await (await getDb()).collection("users").findOne({ email });
    if (!user || !(await verifyPassword(password, user.passwordHash))) return json(res, 401, { error: "E-mail ou senha incorretos." });
    setSession(res, user);
    return json(res, 200, { user: { id: user._id.toString(), name: user.name, email: user.email } });
  } catch (error) { console.error("login:", error); return json(res, 500, { error: "Não foi possível entrar." }); }
}
