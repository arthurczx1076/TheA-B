// GET: devolve as memórias da conta. PUT: grava (a última gravação vale) e apaga do Blob o que deixou de ser usado.
import { del } from '@vercel/blob';
import { currentUser } from './_lib/auth.js';
import { memories } from './_lib/db.js';
import { blobPathnames } from './_lib/media.js';
import { allow, fail, HttpError, readJson, send } from './_lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res, ['GET', 'PUT'])) return;
  try {
    const user = await currentUser(req);
    if (!user) throw new HttpError(401, 'Sua sessão expirou. Entre novamente.');
    const col = await memories();

    if (req.method === 'GET') {
      const doc = await col.findOne({ _id: user.id });
      return send(res, 200, { data: doc?.data ?? null, updatedAt: doc?.updatedAt ?? null });
    }

    const { data } = await readJson(req);
    if (!data || typeof data !== 'object' || !Array.isArray(data.memorias) || data.memorias.length > 500) throw new HttpError(400, 'Dados inválidos.');
    if (JSON.stringify(data).length > 1_500_000) throw new HttpError(413, 'Dados grandes demais.');
    const now = blobPathnames(data, user.id);
    const previous = await col.findOne({ _id: user.id });
    const before = previous?.data?.memorias ? blobPathnames(previous.data, user.id) : new Set();
    const updatedAt = new Date().toISOString();
    await col.updateOne({ _id: user.id }, { $set: { data, updatedAt } }, { upsert: true });
    const removed = [...before].filter(p => !now.has(p));
    if (removed.length) { try { await del(removed); } catch (e) { console.error('Falha ao apagar mídia antiga', e); } }
    send(res, 200, { updatedAt });
  } catch (e) { fail(res, e); }
}
