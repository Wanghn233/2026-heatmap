"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { ImageLightbox } from "@/components/image-lightbox";
import { uploadImageFile } from "@/lib/upload-client";
import {
  isHeicFile,
  normalizeHeicIfNeeded,
  type UploadImagePreset,
} from "@/lib/image-compress";

export type PhotoDraftItem =
  | {
      kind: "existing";
      id: number;
      url: string;
    }
  | {
      kind: "local";
      localId: string;
      file: File;
      previewUrl: string;
      converting?: boolean;
    };

export function createLocalPhotoItems(files: File[]): PhotoDraftItem[] {
  return files.map((file) => ({
    kind: "local",
    localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    file,
    previewUrl: URL.createObjectURL(file),
  }));
}

export function revokeLocalPhotoItems(items: PhotoDraftItem[]) {
  for (const item of items) {
    if (item.kind === "local" && item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
    }
  }
}

/**
 * Uploads all locally-selected photos on submit (with HEIC decoding + WebP compression)
 * and returns the ordered list of persisted media IDs.
 */
export async function commitPhotoDrafts(
  items: PhotoDraftItem[],
  options: {
    preset: UploadImagePreset;
    category: "site_photo" | "hidden_work" | "contract" | "memo_image" | "meal_photo";
    isPublic: boolean;
    stageId?: number | null;
    roomId?: number | null;
  },
  onProgress?: (done: number, total: number) => void,
): Promise<{
  mediaIds: number[];
  uploadedByLocalId: Map<string, { id: number; url: string }>;
}> {
  const localItems = items.filter((item) => item.kind === "local");
  const total = localItems.length;
  let completed = 0;

  if (total > 0) {
    onProgress?.(0, total);
  }

  const uploadedByLocalId = new Map<string, { id: number; url: string }>();

  await Promise.all(
    localItems.map(async (item) => {
      const uploaded = await uploadImageFile(item.file, options);
      uploadedByLocalId.set(item.localId, {
        id: uploaded.id,
        url: options.isPublic
          ? uploaded.url
          : `/api/media/${uploaded.id}/signed-url?raw=1`,
      });
      completed += 1;
      onProgress?.(completed, total);
    }),
  );

  const mediaIds: number[] = [];
  for (const item of items) {
    if (item.kind === "existing") {
      mediaIds.push(item.id);
    } else {
      const uploaded = uploadedByLocalId.get(item.localId);
      if (uploaded) mediaIds.push(uploaded.id);
    }
  }

  return { mediaIds, uploadedByLocalId };
}

export function MultiPhotoPicker({
  items,
  onChange,
  maxCount = 9,
  disabled = false,
  compact = false,
}: {
  items: PhotoDraftItem[];
  onChange: (next: PhotoDraftItem[]) => void;
  maxCount?: number;
  disabled?: boolean;
  compact?: boolean;
}) {
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Clean up object URLs only if component unmounts with remaining local items
  const latestItemsRef = useRef(items);
  latestItemsRef.current = items;
  useEffect(() => {
    return () => {
      revokeLocalPhotoItems(latestItemsRef.current);
    };
  }, []);

  const commitItems = (next: PhotoDraftItem[]) => {
    latestItemsRef.current = next;
    onChange(next);
  };

  const handleSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const remaining = Math.max(0, maxCount - latestItemsRef.current.length);
    if (remaining === 0) return;

    const picked = Array.from(fileList).slice(0, remaining);
    e.target.value = "";
    setDecodeError(null);

    const flags = await Promise.all(picked.map((file) => isHeicFile(file)));
    const newItems: PhotoDraftItem[] = picked.map((file, idx) => ({
      kind: "local",
      localId: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      previewUrl: flags[idx] ? "" : URL.createObjectURL(file),
      converting: flags[idx],
    }));

    commitItems([...latestItemsRef.current, ...newItems]);

    newItems.forEach((draft, idx) => {
      if (draft.kind !== "local" || !flags[idx]) return;
      const targetLocalId = draft.localId;
      const originalFile = draft.file;

      normalizeHeicIfNeeded(originalFile)
        .then((normalizedFile) => {
          const current = latestItemsRef.current;
          const exists = current.some(
            (it) => it.kind === "local" && it.localId === targetLocalId,
          );
          if (!exists) return;

          const previewUrl = URL.createObjectURL(normalizedFile);
          commitItems(
            current.map((it) => {
              if (it.kind === "local" && it.localId === targetLocalId) {
                if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
                return {
                  ...it,
                  file: normalizedFile,
                  previewUrl,
                  converting: false,
                };
              }
              return it;
            }),
          );
        })
        .catch((err) => {
          const current = latestItemsRef.current;
          commitItems(
            current.filter(
              (it) => !(it.kind === "local" && it.localId === targetLocalId),
            ),
          );
          setDecodeError(
            err instanceof Error
              ? err.message
              : "HEIC 图片解析失败，请转为 JPG/PNG 后重试",
          );
        });
    });
  };

  const handleRemove = (index: number) => {
    const target = latestItemsRef.current[index];
    if (target?.kind === "local" && target.previewUrl) {
      URL.revokeObjectURL(target.previewUrl);
    }
    commitItems(latestItemsRef.current.filter((_, i) => i !== index));
  };

  const canAddMore = items.length < maxCount;

  return (
    <div className="space-y-1.5">
      <div
        className={`grid gap-2 ${
          compact ? "grid-cols-4 sm:grid-cols-5" : "grid-cols-3"
        }`}
      >
        {items.map((item, idx) => {
          const key = item.kind === "existing" ? `ex-${item.id}` : item.localId;
          const src = item.kind === "existing" ? item.url : item.previewUrl;
          const isConverting = item.kind === "local" && item.converting;
          return (
            <div
              key={key}
              className="relative aspect-square overflow-hidden rounded-lg border border-hairline bg-subtle"
            >
              {isConverting || !src ? (
                <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-muted">
                  <Loader2 className="h-4 w-4 animate-spin text-accent" />
                  <span className="text-[11px]">转换中</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  aria-label="查看大图"
                  className="block h-full w-full cursor-zoom-in"
                >
                  <img
                    src={src}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </button>
              )}
              {!disabled && (
                <button
                  type="button"
                  onClick={() => handleRemove(idx)}
                  aria-label="移除照片"
                  className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white transition-opacity duration-150 hover:bg-black/80"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}

        {canAddMore && (
          <label
            aria-label="添加照片"
            className={`flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-hairline bg-canvas text-muted transition-colors duration-150 hover:border-accent hover:text-ink active:scale-95 ${
              disabled ? "pointer-events-none opacity-40" : ""
            }`}
          >
            <Plus className="h-5 w-5" />
            {!compact && (
              <span className="text-[12px] tabular-nums">
                {items.length}/{maxCount}
              </span>
            )}
            <input
              type="file"
              accept="image/*,.heic,.heif"
              multiple
              disabled={disabled}
              onChange={handleSelect}
              className="sr-only"
            />
          </label>
        )}
      </div>

      {decodeError && <p className="text-[12px] text-warn">{decodeError}</p>}

      <ImageLightbox
        images={items
          .map((item) => ({
            url: item.kind === "existing" ? item.url : item.previewUrl,
          }))
          .filter((img) => Boolean(img.url))}
        index={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onIndexChange={setLightboxIndex}
      />
    </div>
  );
}
