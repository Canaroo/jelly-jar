/**
 * Offline support for the installed web app. Solo play works with no connection; versus needs the
 * room server, so /ws and /health always go to the network.
 * - Pages: network first (so a new version shows up on the next launch), but the cached copy if the network
 *   fails, errors or takes longer than NAV_TIMEOUT_MS (a dead Wi-Fi or a captive portal can hang for a minute).
 * - Built assets (/assets/*, hashed names): cache first; they never change under the same name.
 * 3.8+: a version installs only once every file it needs to start is cached (all or nothing). Before, a failed
 * download still counted as installed, and the old, working cache was deleted: the next offline launch broke.
 * 3.14+: a new version waits instead of taking over a page that's already running. The page hands over (the
 * 'skipWaiting' message) just before its own update reload, between rounds; otherwise it takes over once every
 * tab is closed. The previous version's cache is kept too, so a tab still on it (or a page mid-handover) finds
 * its own files: GitHub Pages only serves the newest build's.
 * And a cache only ever holds its own version's files. An online launch after a deploy gets the newer page from
 * the network; it's shown, but saved only if every file it links to is in this version's cache (it never is for a
 * newer page). Run-time asset downloads are saved only if they're on this version's file list.
 */
// stamped at build time from app-version.json: a new version gets a fresh cache, the old one is dropped
const VERSION = '__APP_VERSION__';
const CACHE = `jellyjar-${VERSION}`;
const NAV_TIMEOUT_MS = 2500;
/**
 * Files in Vite's list that don't need to be on the phone before the game can start offline. They're
 * cached at run time if they ever load: the WebGPU and web-worker renderers (the game draws with WebGL)
 * and the old .woff fonts (every browser that installs web apps takes the .woff2).
 * 3.14+: Firebase is precached. It only loads at the end of a run, so a page still on an older version
 * needs its own copy kept: once a release changes its file names, GitHub Pages no longer has the old ones.
 */
const SKIP = [/WebGPURenderer/, /webworkerAll/, /\.woff$/];
/** Where this version keeps the list of every file it's made of (SKIP ones included), inside its own cache. */
const FILES_KEY = 'sw-files.json';

/** Same-origin files a page links to, as full URLs. */
function linkedUrls(html) {
  return [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((u) => !/^(https?:|data:|#)/.test(u))
    .map((u) => new URL(u, self.registration.scope).href);
}

self.addEventListener('install', (e) => {
  // no skipWaiting here: a running page keeps its version until it reloads (see the top of this file)
  e.waitUntil(precache());
});

// the page's go-ahead, sent just before its update reload
self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

/** "3.14" > "3.9", compared number by number (as update.ts does). */
function newer(a, b) {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0;
  }
  return false;
}

self.addEventListener('activate', (e) => {
  // only reached once this version's cache is complete. Older caches go, except the newest of them: a tab
  // that's still open on that version (now served by this worker) loads its remaining files from there.
  e.waitUntil(
    caches
      .keys()
      .then((keys) => {
        const older = keys
          .filter((k) => k.startsWith('jellyjar-') && k !== CACHE)
          .sort((a, b) => (newer(a.slice(9), b.slice(9)) ? -1 : 1));
        return Promise.all(keys.filter((k) => k !== CACHE && k !== older[0]).map((k) => caches.delete(k)));
      })
      .then(() => self.clients.claim()),
  );
});

/**
 * The page plus everything it needs, so the very first install already works offline. Any failure rejects,
 * which fails the install: the version already in charge (and its cache) stays until the next try.
 */
async function precache() {
  const res = await fetch('./', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`page: ${res.status}`);
  const html = await res.clone().text();
  const linked = linkedUrls(html);
  // chunks the game loads on demand (the renderer) aren't linked from the page: take them from Vite's list
  const m = await (await fetch('asset-manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r : Promise.reject(new Error(`asset list: ${r.status}`))))).json();
  const files = new Set();
  const all = new Set(); // every file of this version, for run-time caching (SKIP ones too)
  for (const [key, entry] of Object.entries(m)) {
    for (const f of [entry.file, ...(entry.css ?? []), ...(entry.assets ?? [])]) {
      if (!f) continue;
      all.add(new URL(f, self.registration.scope).href);
      if (!SKIP.some((re) => re.test(key) || re.test(f))) files.add(f);
    }
  }
  // deduped as full URLs: the page says "./assets/x.js" where the list says "assets/x.js", and addAll refuses repeats
  const urls = [...new Set([...linked, ...files, 'manifest.webmanifest', 'icons/icon-192.png'].map((u) => new URL(u, self.registration.scope).href))];
  try {
    const cache = await caches.open(CACHE);
    await cache.addAll(urls); // all or nothing: rejects if any file fails
    await cache.put(FILES_KEY, new Response(JSON.stringify([...all, ...urls])));
    await cache.put('./', res); // the page goes in last, so a cache with a page is always complete
  } catch (err) {
    await caches.delete(CACHE);
    throw err;
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // live checks always go to the network
  if (url.pathname.endsWith('/ws') || url.pathname.endsWith('/health') || url.pathname.endsWith('/version.json')) return;

  if (req.mode === 'navigate') {
    let saved = Promise.resolve();
    const net = fetch(req).then((res) => {
      // only a real copy of the page replaces the cached one (never an error page or a portal's login)
      if (res.ok && res.type === 'basic' && !res.redirected) saved = savePage(res.clone());
      return res;
    });
    // a slow page still refreshes the cache after the cached copy was shown
    e.waitUntil(net.then(() => saved).catch(() => {}));
    e.respondWith(
      // this version's own page only: the previous version's cache (kept for its open tabs) has an older one,
      // and another version's page may link files this worker's cache doesn't have
      caches.open(CACHE).then((c) => c.match('./')).then((cached) => {
        if (!cached) return net; // first visit: nothing to fall back on
        const late = new Promise((r) => setTimeout(() => r(cached), NAV_TIMEOUT_MS));
        return Promise.race([net.then((res) => (res.ok ? res : cached), () => cached), late]);
      }),
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && url.pathname.includes('/assets/')) e.waitUntil(saveAsset(req, res.clone()).catch(() => {}));
          return res;
        }),
    ),
  );
});

/**
 * Saves a downloaded page only if this version's cache has every file it links to. After a deploy the network
 * sends the newer page: it links to newer files, so it isn't saved, and an offline launch keeps getting the page
 * that matches this cache. No cache yet (install not done or failed): nothing is saved either.
 */
async function savePage(res) {
  const cache = await caches.open(CACHE);
  const html = await res.clone().text();
  const have = await Promise.all(linkedUrls(html).map((u) => cache.match(u, { ignoreSearch: true })));
  if (have.every(Boolean)) await cache.put('./', res);
}

let fileList; // this version's files, read once per worker start
async function ownFiles(cache) {
  if (!fileList) {
    const res = await cache.match(FILES_KEY);
    fileList = res ? new Set(await res.json()) : null;
  }
  return fileList;
}

/** Saves a file downloaded at run time (the other renderers, the .woff fonts) only if it belongs to this version. */
async function saveAsset(req, res) {
  const cache = await caches.open(CACHE);
  const own = await ownFiles(cache);
  const u = new URL(req.url);
  if (own?.has(u.origin + u.pathname)) await cache.put(req, res);
}
