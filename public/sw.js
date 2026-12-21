const STATIC_CACHE = "shiguang-static-v6";
const PAGE_CACHE = "shiguang-pages-v6";
const IMAGE_CACHE = "shiguang-images-v6";
const PRIVATE_IMAGE_CACHE = "shiguang-private-images-v6";
const SHARE_CACHE = "shiguang-share-v1";
const MAX_CACHED_IMAGES = 150;
const MAX_PRIVATE_IMAGES = 150;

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
  const keep = new Set([
    STATIC_CACHE,
    PAGE_CACHE,
    IMAGE_CACHE,
    PRIVATE_IMAGE_CACHE,
    SHARE_CACHE,
  ]);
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

// 登出时清理所有私有图片、页面与待处理分享缓存
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "CLEAR_PRIVATE_CACHES") {
    event.waitUntil(
      Promise.all([
        caches.delete(PRIVATE_IMAGE_CACHE),
        caches.delete(PAGE_CACHE),
        caches.delete(SHARE_CACHE),
      ]),
    );
  }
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

/**
 * Normalize redirected responses into clean non-redirected Response objects
 * so iOS Safari / WebKit can safely serve them from Cache Storage for <img>.
 */
async function toCacheableResponse(res) {
  if (!res.redirected || res.type === "opaque") return res;
  const blob = await res.blob();
  const headers = new Headers(res.headers);
  if (!headers.has("Content-Type") && blob.type) {
    headers.set("Content-Type", blob.type);
  }
  return new Response(blob, {
    status: res.status || 200,
    statusText: res.statusText || "OK",
    headers,
  });
}

/**
 * Intercept Android / PWA Web Share Target POST /share-target,
 * stash shared images locally in Cache Storage, and redirect to /studio/share.
 */
async function handleShareTarget(request) {
  try {
    const formData = await request.formData();
    const rawFiles = formData.getAll("images");
    const files = rawFiles.filter(
      (item) => typeof item !== "string" && item && item.size > 0,
    );
    const title = String(formData.get("title") || "").trim();
    const text = String(formData.get("text") || "").trim();
    const sharedUrl = String(formData.get("url") || "").trim();

    await caches.delete(SHARE_CACHE);
    const cache = await caches.open(SHARE_CACHE);

    const fileEntries = [];
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const key = `/__share/file-${i}`;
      await cache.put(
        key,
        new Response(file, {
          headers: {
            "Content-Type": file.type || "application/octet-stream",
          },
        }),
      );
      fileEntries.push({
        key,
        name: file.name || `shared-${i + 1}.jpg`,
        type: file.type || "image/jpeg",
        size: file.size || 0,
      });
    }

    await cache.put(
      "/__share/meta.json",
      new Response(
        JSON.stringify({
          createdAt: Date.now(),
          title,
          text,
          url: sharedUrl,
          files: fileEntries,
        }),
        { headers: { "Content-Type": "application/json" } },
      ),
    );
  } catch {
    // Even if parsing fails, still redirect cleanly into the studio share screen
  }

  return Response.redirect("/studio/share?shared=1", 303);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // Web Share Target POST 拦截（本地零上传中转）
  if (
    req.method === "POST" &&
    url.origin === self.location.origin &&
    url.pathname === "/share-target"
  ) {
    event.respondWith(handleShareTarget(req));
    return;
  }

  if (req.method !== "GET") return;

  // 0. 私有媒体图片（按固定 mediaId 不可变缓存，命中直接零网络返回）
  const isPrivateMediaImage =
    url.origin === self.location.origin &&
    /^\/api\/media\/\d+\/signed-url$/.test(url.pathname) &&
    url.searchParams.get("raw") === "1";

  if (isPrivateMediaImage) {
    event.respondWith(
      caches.open(PRIVATE_IMAGE_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;

        const netRes = await fetch(req, { credentials: "same-origin" });
        if (netRes.ok || netRes.type === "opaque") {
          const clean = await toCacheableResponse(netRes.clone());
          cache.put(req, clean.clone());
          trimCache(PRIVATE_IMAGE_CACHE, MAX_PRIVATE_IMAGES);
          return clean;
        }
        return netRes;
      }),
    );
    return;
  }

  // 其他 API 接口不走 SW 缓存（由前端 SWR 本地快照管理）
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

  // 2. 公开图片：Cache-First + 上限清理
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

  // 3. 页面导航：Network-First，断网时回退缓存
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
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
