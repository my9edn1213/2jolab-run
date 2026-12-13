/* Service Worker: app shell + Cache First audio */
const APP_SHELL = "app-shell-v11";
const AUDIO_CACHE = "audio-v3";

const SHELL_URLS = ["./", "./index.html", "./manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(APP_SHELL);
      await cache.addAll(SHELL_URLS);
      self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([APP_SHELL, AUDIO_CACHE]);
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

function isAudioRequest(url) {
  const scopePath = new URL(self.registration.scope).pathname;
  const audioPrefix = scopePath.endsWith("/")
    ? `${scopePath}audio/`
    : `${scopePath}/audio/`;
  return url.pathname.startsWith(audioPrefix);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  if (isAudioRequest(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(AUDIO_CACHE);
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const network = await fetch(req);
          if (network.ok) {
            await cache.put(req, network.clone());
          }
          return network;
        } catch (err) {
          const again = await cache.match(req);
          if (again) return again;
          throw err;
        }
      })(),
    );
    return;
  }

  // App shell: network with cache fallback
  event.respondWith(
    (async () => {
      try {
        const network = await fetch(req);
        if (network.ok && url.origin === self.location.origin) {
          const cache = await caches.open(APP_SHELL);
          await cache.put(req, network.clone());
        }
        return network;
      } catch {
        const cache = await caches.open(APP_SHELL);
        const cached = await cache.match(req);
        if (cached) return cached;
        if (req.mode === "navigate") {
          const fallback =
            (await cache.match("./")) ||
            (await cache.match("./index.html")) ||
            (await cache.match(self.registration.scope));
          if (fallback) return fallback;
        }
        throw new Error("Offline and no cached response");
      }
    })(),
  );
});
