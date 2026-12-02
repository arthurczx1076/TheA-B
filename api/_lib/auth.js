import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getDb } from "./db.js";

const scrypt = promisify(scryptCallback);
const COOKIE = "tha_session";
const DAY = 60 * 60 * 24;

function secret() {
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET.length < 32) {
    throw new Error("AUTH_SECRET precisa ter pelo menos 32 caracteres.");
  }
  return process.env.AUTH_SECRET;
}
function sign(value) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}
function cookieOptions(maxAge = DAY * 7) {
  return `${COOKIE}=${maxAge ? "" : ""}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`;
}
export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = await scrypt(password, salt, 64);
  return `${salt}:${Buffer.from(derived).toString("hex")}`;
}
export async function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || "").split(":");
  if (!salt || !hash) return false;
  const derived = Buffer.from(await scrypt(password, salt, 64));
  const expected = Buffer.from(hash, "hex");
  return expected.length === derived.length && timingSafeEqual(expected, derived);
}
export function setSession(res, user) {
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    sub: user._id.toString(), name: user.name, email: user.email,
    iat: now, exp: now + DAY * 7
  })).toString("base64url");
  const token = `${payload}.${sign(payload)}`;
  res.setHeader("Set-Cookie", `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${DAY * 7}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
}
export function clearSession(res) {
  res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${process.env.NODE_ENV === "production" ? "; Secure" : ""}`);
}
export async function getUser(req) {
  const cookie = req.headers.cookie || "";
  const token = cookie.split(";").map(v => v.trim()).find(v => v.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1);
  if (!token) return null;
  try {
    const [payload, signature] = token.split(".");
    if (!payload || !signature || !timingSafeEqual(Buffer.from(signature), Buffer.from(sign(payload)))) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data.sub || data.exp < Date.now() / 1000) return null;
    const db = await getDb();
    const user = await db.collection("users").findOne({ _id: (await import("mongodb")).ObjectId.createFromHexString(data.sub) }, { projection: { passwordHash: 0 } });
    return user ? { id: user._id.toString(), name: user.name, email: user.email } : null;
  } catch { return null; }
}
export function json(res, status, data) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8").end(JSON.stringify(data));
}
export function requireMethod(req, res, method) {
  if (req.method !== method) { res.setHeader("Allow", method); json(res, 405, { error: "Método não permitido." }); return false; }
  return true;
}
