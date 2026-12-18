/* ==========================================================================
   SERVICE WORKER — FLASH & FAMA: AFTERPARTY HUHEZI ZINEMA (PWA OFFLINE)
   ========================================================================== */

const CACHE_NAME = "flash-fama-shell-v7";

const PRECACHE_URLS = [
  "/",
  "/index.html",
  "/styles.css",
  "/mock-data.js",
  "/state.js",
  "/sync.js",
  "/livecam.js",
  "/qr.js",
  "/app.js",
  "/manifest.webmanifest",
  "/icons/apple-touch-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/splash-750x1334.png",
  "/icons/splash-1170x2532.png",
  "/icons/splash-1290x2796.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Nunca cachear ni interceptar API en tiempo real o SSE
  if (url.origin === self.location.origin && url.pathname.startsWith("/api/")) {
    return;
  }

  // Navegaciones HTML (incluyendo /?view=paparazzi): red con fallback offline a /index.html
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("/index.html", copy));
          }
          return resp;
        })
        .catch(() => caches.match("/index.html"))
    );
    return;
  }

  // Activos estáticos locales: caché primero + refresco en segundo plano
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkPromise = fetch(req)
          .then((resp) => {
            if (resp && resp.ok) {
              const copy = resp.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
            }
            return resp;
          })
          .catch(() => cached);

        return cached || networkPromise;
      })
    );
  }
});
