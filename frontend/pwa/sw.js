/* NimitTech Assets service worker (PWA).
 *
 * Built by vite.config.js: the build id and the app-shell file list are
 * filled in at build time, and the result is served as /sw.js. Only registered in
 * production (src/main.jsx), so development is never cached.
 *
 * What it caches, and how:
 *   /api/*            never. Data always comes from the server.
 *   page navigations  network first; offline -> the cached app shell.
 *   /assets/*         cache first. Vite gives them content hashes, so a file
 *                     never changes; the cache survives deploys, which also
 *                     keeps an open old tab working after a release.
 *   other files       stale-while-revalidate (icons, manifest, fonts).
 */
const BUILD_ID = "__BUILD_ID__";
// The file list is written in here at build time (vite.config.js).
// eslint-disable-next-line no-undef
const PRECACHE = __PRECACHE__;
const SHELL = `shell-${BUILD_ID}`;
const ASSETS = "assets-v1";
const MAX_ASSETS = 150;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith("shell-") && n !== SHELL).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// Keep the hashed-asset cache from growing forever: drop the oldest entries.
async function trim(cache) {
  const entries = await cache.keys();
  for (let i = 0; i < entries.length - MAX_ASSETS; i++) await cache.delete(entries[i]);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // live data, never cached

  // Pages: the newest from the network; the cached shell when offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match("/index.html", { cacheName: SHELL }).then((r) => r || Response.error())),
    );
    return;
  }

  // Hashed build files: cache first.
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.open(ASSETS).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const response = await fetch(request);
        if (response.ok) {
          cache.put(request, response.clone()).then(() => trim(cache));
        }
        return response;
      }),
    );
    return;
  }

  // Everything else (icons, manifest): answer from cache, refresh in the background.
  event.respondWith(
    caches.open(SHELL).then(async (cache) => {
      const hit = await cache.match(request);
      const fresh = fetch(request)
        .then((response) => {
          if (response.ok) cache.put(request, response.clone());
          return response;
        })
        .catch(() => hit);
      return hit || fresh;
    }),
  );
});
