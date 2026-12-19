/* ElevateHub service worker — PWA offline shell.
 * - Navigation & pages: network-first, fallback to cache (offline support).
 * - Static same-origin assets (CSS/JS/images/fonts): stale-while-revalidate.
 * - API calls: network-first, cached fallback for GETs (read-only endpoints).
 * - Uploaded audio (/uploads/*) is never cached (large, sensitive).
 */
const VERSION = "elevatehub-v1";
const SHELL_CACHE = `${VERSION}-shell`;
const PAGE_CACHE = `${VERSION}-pages`;
const API_CACHE = `${VERSION}-api`;

const SHELL_ASSETS = [
  "/",
  "/transcription",
  "/transcription/dashboard",
  "/transcription/privacy",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => !key.startsWith(VERSION))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isNavigationRequest(req) {
  return req.mode === "navigate";
}

function isApiRequest(req) {
  return new URL(req.url).pathname.startsWith("/api/");
}

function isUploadRequest(req) {
  return new URL(req.url).pathname.startsWith("/uploads/");
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return; // never intercept POST/DELETE/...
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // same-origin only
  if (isUploadRequest(req)) return; // don't cache audio files

  // API: network-first, fall back to cached GET response when offline.
  if (isApiRequest(req)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(API_CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((hit) => hit || Response.error()),
        ),
    );
    return;
  }

  // Navigations: network-first with cached page fallback.
  if (isNavigationRequest(req)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(PAGE_CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches
            .match(req)
            .then(
              (hit) =>
                hit ||
                caches
                  .match("/transcription")
                  .then((fallback) => fallback || caches.match("/")),
            ),
        ),
    );
    return;
  }

  // Other same-origin static assets: stale-while-revalidate.
  event.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || network;
    }),
  );
});
