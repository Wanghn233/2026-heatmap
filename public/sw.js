const STATIC_CACHE = "renovation-static-v2";
const PAGE_CACHE = "renovation-pages-v2";
const IMAGE_CACHE = "renovation-images-v2";
const MAX_CACHED_IMAGES = 120;

const SHELL_URLS = ["/", "/schedule", "/gallery", "/logo.svg", "/192.png", "/512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  const keep = new Set([STATIC_CACHE, PAGE_CACHE, IMAGE_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    await Promise.all(keys.slice(0, keys.length - maxItems).map((k) => cache.delete(k)));
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never cache authenticated API calls or private signed URLs
  if (url.pathname.startsWith("/api/")) return;

  // 1. Static JS/CSS/fonts/icons: Cache-First (0ms repeat load)
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith("/_next/static/") ||
      url.pathname === "/logo.svg" ||
      url.pathname === "/192.png" ||
      url.pathname === "/512.png")
  ) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // 2. Public images (local or public R2 CDN, excluding signed query URLs): Cache-First with size cap
  const isImage =
    req.destination === "image" ||
    /\.(webp|png|jpe?g|svg|avif)$/i.test(url.pathname);
  const isSignedUrl = url.search.includes("X-Amz-Signature");

  if (isImage && !isSignedUrl) {
    event.respondWith(
      caches.open(IMAGE_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((res) => {
            if (res.ok) {
              cache.put(req, res.clone());
              trimCache(IMAGE_CACHE, MAX_CACHED_IMAGES);
            }
            return res;
          });
        }),
      ),
    );
    return;
  }

  // 3. Page navigations: Stale-While-Revalidate for public routes, Network-First for /studio
  if (req.mode === "navigate") {
    const isPrivateRoute = url.pathname.startsWith("/studio");
    if (isPrivateRoute) {
      event.respondWith(
        fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(PAGE_CACHE).then((cache) => cache.put(req, copy));
            }
            return res;
          })
          .catch(() => caches.match(req)),
      );
      return;
    }

    event.respondWith(
      caches.open(PAGE_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const networkPromise = fetch(req)
            .then((res) => {
              if (res.ok) cache.put(req, res.clone());
              return res;
            })
            .catch(() => cached);
          return cached || networkPromise;
        }),
      ),
    );
  }
});
