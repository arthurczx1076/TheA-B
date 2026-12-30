// Senhas com scrypt + sal individual e sessão em cookie HttpOnly assinado (HMAC-SHA256).
import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { configError, users } from './db.js';
import { parseCookies } from './http.js';

const scryptAsync = promisify(scrypt);
const COOKIE = 'tha_session';
const MAX_AGE = 60 * 60 * 24 * 30; // 30 dias

const b64u = buf => Buffer.from(buf).toString('base64url');

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(password, stored) {
  const [alg, salt, hash] = String(stored || '').split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const key = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length);
  return key.length === expected.length && timingSafeEqual(key, expected);
}

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw configError('Servidor sem configuração: defina AUTH_SECRET (mínimo 32 caracteres) na Vercel.');
  return s;
}

const sign = body => b64u(createHmac('sha256', secret()).update(body).digest());

export function createToken(userId) {
  const body = b64u(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + MAX_AGE }));
  return `${body}.${sign(body)}`;
}

export function readToken(token) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const good = Buffer.from(sign(body)); const given = Buffer.from(sig);
  if (good.length !== given.length || !timingSafeEqual(good, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return payload.exp > Date.now() / 1000 && typeof payload.sub === 'string' ? payload.sub : null;
  } catch { return null; }
}

const secure = () => (process.env.VERCEL || process.env.NODE_ENV === 'production' ? '; Secure' : '');
export const sessionCookie = userId => `${COOKIE}=${encodeURIComponent(createToken(userId))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${secure()}`;
export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure()}`;

// "id" é o dono das memórias: a própria conta, ou a conta que convidou (spaceId). Todas as APIs de dados usam esse id.
export const publicUser = u => ({ id: u.spaceId ?? u._id, name: u.name, email: u.email });

export async function currentUser(req) {
  const id = readToken(parseCookies(req.headers.cookie)[COOKIE]);
  if (!id) return null;
  const u = await (await users()).findOne({ _id: id });
  return u ? { ...publicUser(u), ownId: u._id } : null;
}
