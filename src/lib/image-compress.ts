"use client";

import imageCompression from "browser-image-compression";

export type UploadImagePreset = "diary" | "meal";

const PRESET_OPTIONS: Record<
  UploadImagePreset,
  { maxSizeMB: number; maxWidthOrHeight: number; initialQuality: number }
> = {
  // 施工日记与现场照片：兼顾细节清晰度与体积
  diary: {
    maxSizeMB: 1.5,
    maxWidthOrHeight: 2048,
    initialQuality: 0.84,
  },
  // 三餐打卡照片：高频轻量化，单张控制在 300 KB 以内，秒传且极省 R2 空间
  meal: {
    maxSizeMB: 0.3,
    maxWidthOrHeight: 1280,
    initialQuality: 0.8,
  },
};

function readImageDimensions(
  file: File,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dims = { width: img.naturalWidth, height: img.naturalHeight };
      URL.revokeObjectURL(url);
      resolve(dims);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: 0, height: 0 });
    };
    img.src = url;
  });
}

/**
 * Compresses mobile photos to WebP before direct R2 upload.
 * Runs on main thread (useWebWorker: false) to avoid external CDN (jsdelivr)
 * script loads inside the library's default Web Worker.
 * Non-image files or undecodable formats fall back to uploading the original file.
 */
export async function prepareFileForUpload(
  file: File,
  preset: UploadImagePreset = "diary",
): Promise<{ file: File; width?: number; height?: number }> {
  if (!file.type.startsWith("image/")) {
    return { file };
  }

  const config = PRESET_OPTIONS[preset];
  try {
    const compressedBlob = await imageCompression(file, {
      ...config,
      useWebWorker: false,
      fileType: "image/webp",
    });

    const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
    const webpFile = new File([compressedBlob], `${baseName}.webp`, {
      type: "image/webp",
    });

    const { width, height } = await readImageDimensions(webpFile);
    return {
      file: webpFile,
      width: width || undefined,
      height: height || undefined,
    };
  } catch {
    const { width, height } = await readImageDimensions(file);
    return {
      file,
      width: width || undefined,
      height: height || undefined,
    };
  }
}
