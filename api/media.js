// Entrega foto/vídeo do Blob privado, só para o dono (confere a sessão e a pasta do arquivo).
import { Readable } from 'node:stream';
import { get } from '@vercel/blob';
import { currentUser } from './_lib/auth.js';
import { allow, fail, HttpError } from './_lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res, ['GET'])) return;
  try {
    const user = await currentUser(req);
    if (!user) throw new HttpError(401, 'Entre para ver este arquivo.');
    const pathname = new URL(req.url, 'http://localhost').searchParams.get('pathname') ?? '';
    if (!pathname.startsWith(user.id + '/') || pathname.includes('..') || pathname.includes('\\')) throw new HttpError(404, 'Arquivo não encontrado.');

    const result = await get(pathname, { access: 'private', ifNoneMatch: req.headers['if-none-match'] || undefined });
    if (!result) throw new HttpError(404, 'Arquivo não encontrado.');
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('ETag', result.blob.etag);
    if (result.statusCode === 304) { res.statusCode = 304; return res.end(); }
    res.statusCode = 200;
    res.setHeader('Content-Type', result.blob.contentType);
    if (result.blob.size) res.setHeader('Content-Length', String(result.blob.size));
    Readable.fromWeb(result.stream).pipe(res);
  } catch (e) { fail(res, e); }
}
