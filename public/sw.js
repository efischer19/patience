// Service worker: precache the app shell so the game opens offline.
// The build stamps BUILD with a new id each build, and PRECACHE with the files
// it wrote, so every deploy gets a fresh cache. A new worker waits until the
// page asks it to take over (on "New deal", or the update notice's button),
// so an update never interrupts a game.
const BUILD = "__BUILD_ID__";
const PRECACHE = __PRECACHE__;
const CACHE = `patience-${BUILD}`;

self.addEventListener("install", (event) => {
  // Bypass the HTTP cache so unhashed assets (max-age=86400) aren't precached
  // stale alongside a freshly revalidated index.html.
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" })))),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("patience-") && key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "skip-waiting") event.waitUntil(self.skipWaiting());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // Any page in scope (e.g. "./?deal=42") is the one-page app.
      if (request.mode === "navigate") {
        return (await cache.match("./index.html")) ?? fetch(request);
      }
      return (await cache.match(request, { ignoreSearch: true })) ?? fetch(request);
    })(),
  );
});
