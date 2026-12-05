/**
 * Offline support for the installed web app. Solo play works with no connection; versus needs the
 * room server, so /ws and /health always go to the network.
 * - Pages: network first (so a new version shows up on the next launch), cached copy when offline.
 * - Built assets (/assets/*, hashed names): cache first; they never change under the same name.
 */
// stamped at build time from app-version.json: a new version gets a fresh cache, the old one is dropped
const VERSION = '__APP_VERSION__';
const CACHE = `jellyjar-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** The page plus everything it links to, so the very first install already works offline. */
async function precache() {
  const cache = await caches.open(CACHE);
  const res = await fetch('./', { cache: 'no-cache' });
  if (!res.ok) return;
  const html = await res.clone().text();
  await cache.put('./', res);
  const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:|data:|#)/.test(u));
  await Promise.all(urls.map((u) => cache.add(u).catch(() => {})));
  await cache.addAll(['manifest.webmanifest', 'icons/icon-192.png']).catch(() => {});
  // chunks the game loads on demand (renderers) aren't linked from the page: take them from Vite's list
  try {
    const m = await (await fetch('asset-manifest.json', { cache: 'no-cache' })).json();
    const files = new Set();
    for (const e of Object.values(m)) [e.file, ...(e.css ?? []), ...(e.assets ?? [])].forEach((f) => f && files.add(f));
    await Promise.all([...files].map((f) => cache.add(f).catch(() => {})));
  } catch {
    /* no list: runtime caching still picks files up as they load */
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // live checks always go to the network
  if (url.pathname.endsWith('/ws') || url.pathname.endsWith('/health') || url.pathname.endsWith('/version.json')) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./', copy));
          return res;
        })
        .catch(() => caches.match('./')),
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && url.pathname.includes('/assets/')) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
