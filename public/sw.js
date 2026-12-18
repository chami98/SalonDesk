// Keeps the front-desk screens opening after a power cut with no network.
// Salon data is not cached here: it lives in IndexedDB.
const CACHE = "shell-v1";
const PAGES = ["/today", "/calendar", "/bill", "/bills", "/customers", "/attention"];
// In development file names do not change with content, so always ask the network first.
const DEV = new URL(self.location.href).searchParams.has("dev");

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

// Sent after sign-in: fetch each screen and the files it needs, before the network goes.
self.addEventListener("message", (e) => {
  if (e.data !== "warm") return;
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      for (const path of PAGES) {
        try {
          const res = await fetch(path, { credentials: "same-origin" });
          if (!res.ok || res.redirected) continue;
          await cache.put(path, res.clone());
          const html = await res.text();
          const assets = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) || [])];
          await Promise.all(assets.map(async (a) => (await cache.match(a)) || cache.add(a).catch(() => {})));
        } catch {
          return;
        }
      }
    })(),
  );
});

async function networkFirst(request, key) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(request);
    if (res.ok && !res.redirected) cache.put(key, res.clone());
    return res;
  } catch (error) {
    const hit = await cache.match(key, { ignoreVary: true });
    if (hit) return hit;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(DEV ? networkFirst(request, request) : cacheFirst(request));
  } else if (request.mode === "navigate" && PAGES.includes(url.pathname)) {
    e.respondWith(networkFirst(request, url.pathname));
  }
});
