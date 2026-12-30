// GET: devolve as memórias da conta. PUT: grava (a última gravação vale) e apaga do Blob o que deixou de ser usado.
import { del } from '@vercel/blob';
import { currentUser } from './_lib/auth.js';
import { covers, memories } from './_lib/db.js';
import { blobPathnames, MEDIA } from './_lib/media.js';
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

    const { data: incoming, base } = await readJson(req);
    if (!incoming || typeof incoming !== 'object' || !Array.isArray(incoming.memorias) || incoming.memorias.length > 500) throw new HttpError(400, 'Dados inválidos.');
    if (JSON.stringify(incoming).length > 1_500_000) throw new HttpError(413, 'Dados grandes demais.');
    const previous = await col.findOne({ _id: user.id });
    const updatedAt = new Date().toISOString();

    // Duas pessoas editam as mesmas memórias: se o aparelho estava desatualizado (base != versão atual),
    // mantém as memórias que a outra pessoa adicionou depois da versão que este aparelho conhecia.
    const firstSeen = new Map((previous?.seen ?? []).map(x => [x.id, x.t]));
    let data = incoming, merged = false;
    if (previous?.data?.memorias && (base ?? null) !== previous.updatedAt) {
      const ids = new Set(incoming.memorias.map(m => m.id));
      const kept = previous.data.memorias.filter(m => !ids.has(m.id) && (firstSeen.get(m.id) ?? previous.updatedAt ?? '') > (base ?? ''));
      if (kept.length) {
        if (incoming.memorias.length + kept.length > 500) throw new HttpError(413, 'Memórias demais.');
        data = { ...incoming, memorias: [...incoming.memorias, ...kept] };
        merged = true;
      }
    }

    const now = blobPathnames(data, user.id);
    const before = previous?.data?.memorias ? blobPathnames(previous.data, user.id) : new Set();
    const seen = data.memorias.map(m => ({ id: m.id, t: firstSeen.get(m.id) ?? updatedAt }));
    await col.updateOne({ _id: user.id }, { $set: { data, updatedAt, seen } }, { upsert: true });
    const removed = [...before].filter(p => !now.has(p));
    if (removed.length) { try { await del(removed); } catch (e) { console.error('Falha ao apagar mídia antiga', e); } }
    if (removed.length) { try { await (await covers()).updateOne({ _id: user.id }, { $pull: { items: { $in: removed.map(p => MEDIA + encodeURIComponent(p)) } } }); } catch (e) { console.error('Falha ao limpar a capa', e); } }
    send(res, 200, { updatedAt, merged });
  } catch (e) { fail(res, e); }
}
