import { get } from "@vercel/blob";
import { getUser, json, requireMethod } from "./_lib/auth.js";

export default async function handler(req, res) {
  if (!requireMethod(req, res, "GET")) return;
  const user = await getUser(req);
  if (!user) return json(res, 401, { error: "Não autorizado." });
  const pathname = String(req.query?.pathname || "");
  if (!pathname || !pathname.startsWith(user.id + "/") || pathname.includes("..")) return json(res, 404, { error: "Arquivo não encontrado." });
  try {
    const result = await get(pathname, { access: "private", ifNoneMatch: req.headers["if-none-match"] });
    if (!result) return res.status(404).end("Arquivo não encontrado.");
    if (result.statusCode === 304) return res.status(304).setHeader("ETag", result.blob.etag).end();
    res.setHeader("Content-Type", result.blob.contentType || "application/octet-stream");
    res.setHeader("Content-Length", String(result.blob.size));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    if (result.blob.etag) res.setHeader("ETag", result.blob.etag);
    const reader = result.stream.getReader();
    res.status(200);
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!res.write(Buffer.from(value))) await new Promise(resolve => res.once("drain", resolve));
    }
    res.end();
  } catch (error) {
    console.error("media:", error);
    return res.status(404).end("Arquivo não encontrado.");
  }
}
