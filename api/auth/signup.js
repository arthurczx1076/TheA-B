
import { randomUUID } from 'node:crypto';
import { hashPassword, publicUser, sessionCookie } from '../_lib/auth.js';
import { users } from '../_lib/db.js';
import { allow, fail, HttpError, readJson, send } from '../_lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;

  try {
    // Bloqueia novos cadastros quando ALLOW_SIGNUP=false
    if (process.env.ALLOW_SIGNUP === 'false') {
      throw new HttpError(
        403,
        'O cadastro está fechado. Use uma conta que já existe.'
      );
    }

    const body = await readJson(req, 20_000);
    const name = String(body.name ?? '').trim();
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');

    if (name.length < 2 || name.length > 60) {
      throw new HttpError(400, 'Digite seu nome (de 2 a 60 letras).');
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) {
      throw new HttpError(400, 'Digite um e-mail válido.');
    }

    if (password.length < 6 || password.length > 200) {
      throw new HttpError(400, 'A senha precisa ter pelo menos 6 caracteres.');
    }

    const col = await users();

    // Limite padrão de 5 contas, configurável pela variável MAX_USERS.
    const max = Number(process.env.MAX_USERS ?? 5);

    if ((await col.countDocuments({})) >= max) {
      throw new HttpError(403, 'O cadastro está fechado. Use uma conta que já existe.');
    }

    const doc = {
      _id: randomUUID(),
      name,
      email,
      passwordHash: await hashPassword(password),
      createdAt: new Date().toISOString()
    };

    try {
      await col.insertOne(doc);
    } catch (e) {
      if (e?.code === 11000) {
        throw new HttpError(409, 'Este e-mail já tem conta. Use a aba Entrar.');
      }
      throw e;
    }

    send(res, 201, { user: publicUser(doc) }, {
      'Set-Cookie': sessionCookie(doc._id)
    });

  } catch (e) {
    fail(res, e);
  }
}
