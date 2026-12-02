import { getDb } from "./_lib/db.js";
import { getUser, json, requireMethod } from "./_lib/auth.js";
import { ObjectId } from "mongodb";
import { del } from "@vercel/blob";

function mediaPath(url) {
  try { return new URL(url, "https://local.invalid").searchParams.get("pathname"); } catch { return null; }
}
function collectPaths(data) {
  const paths = new Set();
  for (const memory of data?.memorias || []) {
    for (const image of memory.imagens || []) {
      const p = mediaPath(image); if (p) paths.add(p);
    }
    for (const video of memory.videos || []) {
      for (const key of ["arquivo", "capa"]) { const p = mediaPath(video[key]); if (p) paths.add(p); }
    }
  }
  return paths;
}
export default async function handler(req, res) {
  const user = await getUser(req);
  if (!user) return json(res, 401, { error: "Sua sessão expirou. Entre novamente." });
  try {
    const collection = (await getDb()).collection("memories");
    if (req.method === "GET") {
      const saved = await collection.findOne({ userId: new ObjectId(user.id) });
      return json(res, 200, { data: saved?.data || null, updatedAt: saved?.updatedAt?.toISOString?.() || null });
    }
    if (!requireMethod(req, res, "PUT")) return;
    const data = req.body?.data;
    if (!data || !Array.isArray(data.memorias)) return json(res, 400, { error: "Formato de memórias inválido." });
    if (JSON.stringify(data).length > 12 * 1024 * 1024) return json(res, 413, { error: "O arquivo de memórias ficou muito grande." });
    const now = new Date();
    const previous = await collection.findOne({ userId: new ObjectId(user.id) });
    await collection.updateOne(
      { userId: new ObjectId(user.id) },
      { $set: { data, updatedAt: now } },
      { upsert: true }
    );
    const oldPaths = collectPaths(previous?.data);
    const newPaths = collectPaths(data);
    for (const path of oldPaths) if (!newPaths.has(path) && path.startsWith(user.id + "/")) {
      try { await del(path, { access: "private" }); } catch (error) { console.warn("blob cleanup:", error?.message); }
    }
    return json(res, 200, { ok: true, updatedAt: now.toISOString() });
  } catch (error) {
    console.error("memories:", error);
    return json(res, 500, { error: "Não foi possível sincronizar as memórias." });
  }
}
