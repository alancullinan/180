/* To release: bump the number here AND every ?v= in index.html.
   tests/static.test.js fails if they disagree. */
const CACHE_NAME = '180-v6';
const V = CACHE_NAME.split('-v')[1];
const SHELL = './index.html';
const PRECACHE = [SHELL, `./style.css?v=${V}`, `./engine.js?v=${V}`, `./games.js?v=${V}`, `./app.js?v=${V}`,
  './manifest.webmanifest', './fonts/barlow-600.woff2', './fonts/barlow-700.woff2', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME)
    .then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Other apps can share this origin on GitHub Pages, so only touch our own caches.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('180-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.searchParams.has('probe')) return;
  e.respondWith(e.request.mode === 'navigate' ? page(e.request) : asset(e.request));
});

/** Network first, so a new release is picked up; the saved copy if offline or slow. */
async function page(request) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(SHELL);
  const network = fetch(request, { cache: 'no-cache' }).then((r) => (r.ok || !saved ? r : saved));
  if (!saved) return network;
  const slow = new Promise((r) => setTimeout(r, 3000, saved));
  return Promise.race([network.catch(() => saved), slow]);
}

/** Exact URL match including ?v=, so a new version is never answered by an old file. */
async function asset(request) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(request);
  if (hit) return hit;
  const r = await fetch(request);
  if (r.ok) cache.put(request, r.clone());
  return r;
}
