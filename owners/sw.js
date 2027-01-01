/* Ajyal owners dashboard PWA service worker v18.
   Network-first for page and data so figures are never stale; cache is offline fallback only. */
const CACHE = 'ajyal-owners-pwa-v18';
const SHELL = ['./manifest.webmanifest?v=18', './icons/icon-192.png?v=18', './icons/icon-512.png?v=18', './icons/apple-touch-icon.png?v=18'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const isData = url.pathname.endsWith('/data.json');
  if (req.mode === 'navigate' || isData) {
    e.respondWith(fetch(req, { cache: 'no-store' }).then(res => {
      if (!isData) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./', copy)); }
      return res;
    }).catch(() => isData ? new Response('{}', { headers: { 'Content-Type': 'application/json' } }) : caches.match('./', { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(cached => {
    const network = fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; }).catch(() => cached);
    return cached || network;
  }));
});
