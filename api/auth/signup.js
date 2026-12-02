import { getDb } from "../_lib/db.js";
import { hashPassword, setSession, json, requireMethod } from "../_lib/auth.js";

export default async function handler(req, res) {
  if (!requireMethod(req, res, "POST")) return;
  try {
    const { name, email, password } = req.body || {};
    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (cleanName.length < 2) return json(res, 400, { error: "Digite seu nome (pelo menos 2 letras)." });
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) return json(res, 400, { error: "Digite um e-mail válido." });
    if (String(password || "").length < 6) return json(res, 400, { error: "A senha precisa ter pelo menos 6 caracteres." });
    const db = await getDb();
    const user = { name: cleanName, email: cleanEmail, passwordHash: await hashPassword(password), createdAt: new Date() };
    try { const result = await db.collection("users").insertOne(user); user._id = result.insertedId; }
    catch (error) { if (error?.code === 11000) return json(res, 409, { error: "Este e-mail já tem conta. Use a aba Entrar." }); throw error; }
    setSession(res, user);
    return json(res, 201, { user: { id: user._id.toString(), name: user.name, email: user.email } });
  } catch (error) { console.error("signup:", error); return json(res, 500, { error: "Não foi possível criar a conta." }); }
}
