// Capa do site: GET devolve as fotos e o layout escolhidos; PUT grava (só fotos da própria conta).
import { currentUser } from './_lib/auth.js';
import { covers } from './_lib/db.js';
import { checkImageRef } from './_lib/media.js';
import { allow, fail, HttpError, readJson, send } from './_lib/http.js';

const LAYOUTS = ['mosaic', 'polaroid', 'strip', 'grid', 'feature', 'columns'];
const MAX_ITEMS = 12;

export default async function handler(req, res) {
  if (!allow(req, res, ['GET', 'PUT'])) return;
  try {
    const user = await currentUser(req);
    if (!user) throw new HttpError(401, 'Sua sessão expirou. Entre novamente.');
    const col = await covers();

    if (req.method === 'GET') {
      const doc = await col.findOne({ _id: user.id });
      return send(res, 200, { items: doc?.items ?? null, layout: doc?.layout ?? 'mosaic' });
    }

    const body = await readJson(req, 20_000);
    const layout = LAYOUTS.includes(body.layout) ? body.layout : 'mosaic';
    if (!Array.isArray(body.items) || body.items.length > MAX_ITEMS) throw new HttpError(400, `Escolha até ${MAX_ITEMS} fotos.`);
    const items = [...new Set(body.items.map(r => checkImageRef(r, user.id)))];
    await col.updateOne({ _id: user.id }, { $set: { items, layout, updatedAt: new Date().toISOString() } }, { upsert: true });
    send(res, 200, { items, layout });
  } catch (e) { fail(res, e); }
}
