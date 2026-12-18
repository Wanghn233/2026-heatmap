"use client";

import {
  prepareFileForUpload,
  type UploadImagePreset,
} from "@/lib/image-compress";

export type UploadedPhoto = {
  id: number;
  url: string;
  caption: string;
  width?: number | null;
  height?: number | null;
};

export async function uploadImageFile(
  rawFile: File,
  options: {
    preset?: UploadImagePreset;
    category: "site_photo" | "hidden_work" | "contract" | "memo_image" | "meal_photo";
    isPublic: boolean;
    stageId?: number | null;
    roomId?: number | null;
    caption?: string;
  },
): Promise<UploadedPhoto> {
  const prepared = await prepareFileForUpload(rawFile, options.preset ?? "diary");

  const presignRes = await fetch("/api/upload/presign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      filename: prepared.file.name,
      mimeType: prepared.file.type,
      sizeBytes: prepared.file.size,
      category: options.category,
      isPublic: options.isPublic,
    }),
  });

  const presignData = await presignRes.json().catch(() => ({}));
  if (!presignRes.ok) {
    throw new Error(presignData.error || "获取上传权限失败，请检查存储配置");
  }

  const putRes = await fetch(presignData.uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": prepared.file.type,
    },
    body: prepared.file,
  });

  if (!putRes.ok) {
    throw new Error("照片上传失败，请检查网络或跨域配置后重试");
  }

  const mediaRes = await fetch("/api/media", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bucketType: presignData.bucketType,
      objectKey: presignData.objectKey,
      mimeType: prepared.file.type,
      sizeBytes: prepared.file.size,
      width: prepared.width ?? null,
      height: prepared.height ?? null,
      category: options.category,
      caption: options.caption ?? null,
      stageId: options.stageId ?? null,
      roomId: options.roomId ?? null,
      isPublic: options.isPublic,
    }),
  });

  const mediaData = await mediaRes.json().catch(() => ({}));
  if (!mediaRes.ok) {
    throw new Error(mediaData.error || "保存图片信息失败");
  }

  return {
    id: mediaData.media.id,
    url: mediaData.media.url,
    caption: mediaData.media.caption ?? "",
    width: mediaData.media.width,
    height: mediaData.media.height,
  };
}
