const STATIC_CACHE = "renovation-static-v3";
const PAGE_CACHE = "renovation-pages-v3";
const IMAGE_CACHE = "renovation-images-v3";
const MAX_CACHED_IMAGES = 120;

// 只预缓存纯静态图标资源，绝不预缓存依赖登录态的 HTML 页面
const SHELL_URLS = ["/logo.svg", "/192.png", "/512.png"];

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
    await Promise.all(
      keys.slice(0, keys.length - maxItems).map((k) => cache.delete(k)),
    );
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // 接口请求永不走 SW 缓存
  if (url.pathname.startsWith("/api/")) return;

  // 1. 静态 JS / CSS / 字体 / 图标：Cache-First（零网络延迟）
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

  // 2. 公开图片（排除私有签名链接与 /api/media）：Cache-First + 上限清理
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

  // 3. 所有页面导航统一 Network-First：确保登录态与重定向实时生效，仅断网时回退缓存
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          // 仅缓存非重定向的正常页面，避免把未登录首页或跳转结果锁进缓存
          if (res.ok && !res.redirected && url.pathname !== "/") {
            const copy = res.clone();
            caches.open(PAGE_CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req)),
    );
  }
});
