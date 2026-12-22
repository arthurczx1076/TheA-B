// Service worker do app instalável. Guarda o "esqueleto" do site (visual, fontes, ícones) para abrir
// rápido e funcionar sem sinal. NUNCA mexe em /api/*: contas, memórias e fotos sempre vêm do servidor.
const VERSION = 'v1';
const SHELL = `tha-shell-${VERSION}`;
const STATIC = `tha-static-${VERSION}`;
const SHELL_URLS = ['/', '/style.css', '/polish.css', '/script.js', '/extras.js', '/config.js', '/favicon.svg', '/manifest.webmanifest'];
const STATIC_URLS = [
  '/fonts/poppins-400.woff2', '/fonts/poppins-500.woff2', '/fonts/poppins-600.woff2', '/fonts/poppins-700.woff2',
  '/fonts/cormorant-garamond-latin-500-normal.woff2', '/fonts/cormorant-garamond-latin-600-normal.woff2',
  '/fonts/cormorant-garamond-latin-500-italic.woff2', '/fonts/cormorant-garamond-latin-600-italic.woff2',
  '/icons/icon-192.png',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const [shell, stat] = await Promise.all([caches.open(SHELL), caches.open(STATIC)]);
    await Promise.allSettled([
      ...SHELL_URLS.map(u => shell.add(new Request(u, { cache: 'reload' }))),
      ...STATIC_URLS.map(u => stat.add(u)),
    ]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== SHELL && k !== STATIC) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Visual e páginas: tenta a internet (3,5 s); se falhar ou demorar muito, usa o que está guardado.
async function networkFirst(req, key) {
  const cache = await caches.open(SHELL);
  const cacheKey = key || req;
  const net = fetch(req).then(r => { if (r.ok) cache.put(cacheKey, r.clone()); return r; });
  net.catch(() => {});
  try {
    return await Promise.race([net, new Promise((_, rej) => setTimeout(() => rej(new Error('lento')), 3500))]);
  } catch {
    const hit = await cache.match(cacheKey, { ignoreSearch: true });
    if (hit) return hit;
    return net.catch(() => new Response('Sem conexão.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }));
  }
}

// Fontes, imagens e ícones não mudam: usa o guardado e só busca se faltar.
async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) cache.put(req, r.clone());
  return r;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return;           // nunca intercepta a API
  if (url.pathname === '/sw.js') return;
  if (req.mode === 'navigate') return event.respondWith(networkFirst(req, '/'));
  if (/^\/(fonts|images|icons)\//.test(url.pathname) || url.pathname === '/favicon.svg') return event.respondWith(cacheFirst(req));
  event.respondWith(networkFirst(req));
});
