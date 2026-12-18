/* ==========================================================================
   SERVICE WORKER — FLASH & FAMA: HUHEZINEMA AFTERPARTY (PWA OFFLINE)
   ========================================================================== */

const CACHE_NAME = "flash-fama-shell-v8";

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

  // Inoiz ez cacheatu API edo SSE denbora errealeko eskaerak
  if (url.origin === self.location.origin && url.pathname.startsWith("/api/")) {
    return;
  }

  // HTML nabigazioak: sarea lehenik, konexiorik gabe cacheko /index.html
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

  // Tokiko fitxategiak: sarea lehenik azken bertsioa beti jasotzeko, eta lineaz kanpo cachea
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return resp;
        })
        .catch(() => caches.match(req))
    );
  }
});
