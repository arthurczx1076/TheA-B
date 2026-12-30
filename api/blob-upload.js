// Autoriza o envio direto do navegador para o Blob PRIVADO (o arquivo não passa pela função).
import { handleUpload } from '@vercel/blob/client';
import { currentUser } from './_lib/auth.js';
import { allow, fail, HttpError, readJson, send } from './_lib/http.js';

const MAX_MB = Number(process.env.MAX_UPLOAD_MB ?? 50);

export default async function handler(req, res) {
  if (!allow(req, res, ['POST'])) return;
  try {
    const body = await readJson(req, 200_000);
    const json = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async pathname => {
        const user = await currentUser(req);
        if (!user) throw new HttpError(401, 'Sua sessão expirou. Entre novamente.');
        if (!pathname.startsWith(user.id + '/') || pathname.includes('..') || pathname.includes('\\')) throw new HttpError(403, 'Caminho de arquivo não permitido.');
        return { allowedContentTypes: ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v', 'video/3gpp', 'video/ogg', 'video/x-matroska'], maximumSizeInBytes: MAX_MB * 1024 * 1024, addRandomSuffix: true, tokenPayload: JSON.stringify({ userId: user.id }) };
      },
      onUploadCompleted: async () => {},
    });
    send(res, 200, json);
  } catch (e) {
    if (e instanceof HttpError) return fail(res, e);
    console.error(e); send(res, 400, { error: e?.message || 'Não foi possível autorizar o envio.' });
  }
}
