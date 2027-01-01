/* Osool Al-Dawaa dashboard PWA service worker.
   Network-first for pages and data so figures stay fresh;
   cache is only an offline fallback. */
const CACHE = 'osool-pwa-v4-logo-white';
const SHELL = [
  './',
  './manifest.webmanifest?v=4',
  './icons/osool-logo-white-192-v4.png',
  './icons/osool-logo-white-512-v4.png',
  './icons/osool-logo-white-apple-180-v4.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isPage = req.mode === 'navigate';
  const isData = url.pathname.endsWith('/data.json') || url.pathname.endsWith('data.json');
  const isPwaAsset = url.pathname.endsWith('manifest.webmanifest') || url.pathname.includes('/icons/');

  if (isPage || isData || isPwaAsset) {
    // Fresh first; fall back to the last cached copy only when offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(isPage ? './' : req, copy));
          return res;
        })
        .catch(() => caches.match(isPage ? './' : req))
    );
    return;
  }

  // Static assets: stale-while-revalidate.
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
