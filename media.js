// Referências de mídia nas memórias: só aceita os arquivos da própria conta.
import { HttpError } from './http.js';

export const MEDIA = '/api/media?pathname=';
const STATIC_IMAGE = /^(\.\/)?images\/[\w.-]+$/; // fotos de exemplo que vêm com o site

// Valida cada referência de mídia e devolve só os arquivos do Blob; recusa os de outras contas.
export function blobPathnames(data, userId) {
  const found = new Set();
  const check = ref => {
    if (typeof ref !== 'string') throw new HttpError(400, 'Dados inválidos.');
    if (STATIC_IMAGE.test(ref)) return;
    if (!ref.startsWith(MEDIA)) throw new HttpError(400, 'Referência de mídia inválida.');
    let pathname; try { pathname = decodeURIComponent(ref.slice(MEDIA.length)); } catch { throw new HttpError(400, 'Referência de mídia inválida.'); }
    if (!pathname.startsWith(userId + '/') || pathname.includes('..') || pathname.includes('\\')) throw new HttpError(403, 'Arquivo de outra conta.');
    found.add(pathname);
  };
  for (const m of data.memorias) {
    if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !Array.isArray(m.imagens) || !Array.isArray(m.videos)) throw new HttpError(400, 'Dados inválidos.');
    m.imagens.forEach(check);
    for (const v of m.videos) { if (!v || typeof v !== 'object') throw new HttpError(400, 'Dados inválidos.'); check(v.arquivo); check(v.capa); }
  }
  return found;
}

// Valida UMA referência de foto (usada pela capa): só imagens de exemplo ou arquivos da própria conta.
export function checkImageRef(ref, userId) {
  if (typeof ref !== 'string' || ref.length > 600) throw new HttpError(400, 'Foto inválida.');
  if (STATIC_IMAGE.test(ref)) return ref;
  if (!ref.startsWith(MEDIA)) throw new HttpError(400, 'Foto inválida.');
  let pathname; try { pathname = decodeURIComponent(ref.slice(MEDIA.length)); } catch { throw new HttpError(400, 'Foto inválida.'); }
  if (!pathname.startsWith(userId + '/') || pathname.includes('..') || pathname.includes('\\')) throw new HttpError(403, 'Arquivo de outra conta.');
  return ref;
}
