// Service worker : permet d'ouvrir l'appli sans réseau. Les données de l'utilisateur ne passent jamais ici
// (elles sont dans le navigateur) ; on ne met en cache que le code de l'appli et le catalogue.
const CACHE = 'lsm-v1';
const SHELL = ['./', 'manifest.json', 'icon-192.png', 'icon-512.png', 'catalog.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(req, fallbackKey) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(fallbackKey ?? req, res.clone());
    return res;
  } catch {
    return (await cache.match(fallbackKey ?? req)) ?? Response.error();
  }
}

// Sert tout de suite la copie en cache et rafraîchit en arrière-plan (le catalogue se met à jour à la visite suivante).
async function staleWhileRevalidate(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req);
  const refresh = fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; }).catch(() => cached);
  return cached ?? refresh;
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // images Community Dragon : cache HTTP normal du navigateur
  const base = new URL('./', self.location).pathname;
  const rel = url.pathname.slice(base.length);
  if (req.mode === 'navigate') return e.respondWith(networkFirst(req, new Request(new URL('./', self.location))));
  if (rel === 'catalog.json') return e.respondWith(staleWhileRevalidate(req));
  if (rel.startsWith('assets/')) return e.respondWith(cacheFirst(req)); // fichiers au nom haché : jamais modifiés
  e.respondWith(networkFirst(req));
});
