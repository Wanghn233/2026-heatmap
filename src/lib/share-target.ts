"use client";

export type ShareDestination = "meal" | "diary" | "memo" | "expense";

export type SharedPayload = {
  title: string;
  text: string;
  url: string;
  files: File[];
};

const SHARE_CACHE_NAME = "shiguang-share-v1";

type ShareMeta = {
  createdAt?: number;
  title?: string;
  text?: string;
  url?: string;
  files?: Array<{
    key: string;
    name: string;
    type: string;
    size: number;
  }>;
};

let pendingHandoff: {
  target: ShareDestination;
  payload: SharedPayload;
} | null = null;

export async function readSharedPayloadFromCache(): Promise<SharedPayload | null> {
  if (typeof window === "undefined" || !("caches" in window)) return null;
  try {
    const cache = await window.caches.open(SHARE_CACHE_NAME);
    const metaRes = await cache.match("/__share/meta.json");
    if (!metaRes) return null;

    const meta = (await metaRes.json()) as ShareMeta;
    const files: File[] = [];

    for (const entry of meta.files ?? []) {
      const fileRes = await cache.match(entry.key);
      if (!fileRes) continue;
      const blob = await fileRes.blob();
      files.push(
        new File([blob], entry.name || "shared.jpg", {
          type: entry.type || blob.type || "image/jpeg",
        }),
      );
    }

    const title = (meta.title ?? "").trim();
    const text = (meta.text ?? "").trim();
    const url = (meta.url ?? "").trim();

    if (files.length === 0 && !title && !text && !url) {
      return null;
    }

    return { title, text, url, files };
  } catch {
    return null;
  }
}

export async function clearSharedPayloadCache(): Promise<void> {
  if (typeof window === "undefined" || !("caches" in window)) return;
  try {
    await window.caches.delete(SHARE_CACHE_NAME);
  } catch {
    // Ignore cache cleanup errors
  }
}

export function setPendingShareHandoff(
  target: ShareDestination,
  payload: SharedPayload,
): void {
  pendingHandoff = { target, payload };
}

export function consumePendingShareHandoff(
  target: ShareDestination,
): SharedPayload | null {
  if (!pendingHandoff || pendingHandoff.target !== target) return null;
  const payload = pendingHandoff.payload;
  pendingHandoff = null;
  return payload;
}
