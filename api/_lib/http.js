// Utilidades HTTP usadas por todas as funções (somente APIs padrão do Node).
export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function send(res, status, body, headers = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

export function fail(res, error) {
  if (error instanceof HttpError) return send(res, error.status, { error: error.message });
  console.error(error);
  const message = error?.code === 'CONFIG' ? error.message : 'Erro interno do servidor. Tente novamente.';
  return send(res, 500, { error: message });
}

export function allow(req, res, methods) {
  if (methods.includes(req.method)) return true;
  res.setHeader('Allow', methods.join(', '));
  send(res, 405, { error: 'Método não permitido.' });
  return false;
}

export async function readJson(req, limit = 1_500_000) {
  let body = req.body;
  if (body === undefined) {
    const chunks = []; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > limit) throw new HttpError(413, 'Requisição grande demais.'); chunks.push(chunk); }
    body = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.isBuffer(body)) body = body.toString('utf8');
  if (typeof body === 'string') { try { body = body ? JSON.parse(body) : {}; } catch { throw new HttpError(400, 'JSON inválido.'); } }
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Corpo da requisição inválido.');
  return body;
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) { try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* ignora cookie inválido */ } }
  }
  return out;
}
