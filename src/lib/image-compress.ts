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

const HEIC_BRANDS = new Set([
  "heic",
  "heix",
  "hevc",
  "hevx",
  "mif1",
  "msf1",
  "heim",
  "heis",
  "hevm",
  "hevs",
]);

const heicConversionCache = new WeakMap<File, Promise<File>>();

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
 * Fast local HEIC/HEIF detection via MIME, extension, or ISO BMFF `ftyp` magic bytes
 * (handles HEIC files whose extension was renamed to .jpg or whose MIME is empty).
 */
export async function isHeicFile(file: File): Promise<boolean> {
  const mime = (file.type || "").toLowerCase();
  if (mime === "image/heic" || mime === "image/heif") {
    return true;
  }
  if (/\.(heic|heif|hif)$/i.test(file.name)) {
    return true;
  }
  if (file.size < 12) return false;
  try {
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const boxType = String.fromCharCode(
      header[4],
      header[5],
      header[6],
      header[7],
    );
    if (boxType !== "ftyp") return false;
    const brand = String.fromCharCode(
      header[8],
      header[9],
      header[10],
      header[11],
    ).toLowerCase();
    return HEIC_BRANDS.has(brand);
  } catch {
    return false;
  }
}

/**
 * Decodes HEIC/HEIF files to WebP locally in the browser when the browser
 * cannot decode HEIC natively (e.g. Chrome/Android/Firefox).
 * Uses WeakMap caching so preview conversion and upload share the same task.
 */
export function normalizeHeicIfNeeded(file: File): Promise<File> {
  const cached = heicConversionCache.get(file);
  if (cached) return cached;

  const task = (async () => {
    const heic = await isHeicFile(file);
    if (!heic) return file;

    // Safari / WebKit decodes HEIC natively; skip downloading the WASM decoder
    const nativeDims = await readImageDimensions(file);
    if (nativeDims.width > 0 && nativeDims.height > 0) {
      return file;
    }

    try {
      const { heicTo } = await import("heic-to/next");
      let convertedBlob: Blob;
      try {
        convertedBlob = await heicTo({
          blob: file,
          type: "image/webp",
          quality: 0.92,
        });
      } catch {
        convertedBlob = await heicTo({
          blob: file,
          type: "image/jpeg",
          quality: 0.92,
        });
      }

      const isWebp = convertedBlob.type === "image/webp";
      const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
      return new File(
        [convertedBlob],
        `${baseName}.${isWebp ? "webp" : "jpg"}`,
        { type: isWebp ? "image/webp" : "image/jpeg" },
      );
    } catch {
      heicConversionCache.delete(file);
      throw new Error("HEIC 图片解析失败，请转为 JPG/PNG 后重试");
    }
  })();

  heicConversionCache.set(file, task);
  return task;
}

/**
 * Compresses mobile photos to WebP before direct R2 upload.
 * Automatically decodes HEIC/HEIF locally when needed, and runs compression
 * on main thread (useWebWorker: false) to avoid external CDN script loads.
 */
export async function prepareFileForUpload(
  file: File,
  preset: UploadImagePreset = "diary",
): Promise<{ file: File; width?: number; height?: number }> {
  const isImage = file.type.startsWith("image/") || (await isHeicFile(file));
  if (!isImage) {
    return { file };
  }

  const sourceFile = await normalizeHeicIfNeeded(file);
  const config = PRESET_OPTIONS[preset];

  try {
    const compressedBlob = await imageCompression(sourceFile, {
      ...config,
      useWebWorker: false,
      fileType: "image/webp",
    });

    const baseName = sourceFile.name.replace(/\.[^.]+$/, "") || "photo";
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
    const { width, height } = await readImageDimensions(sourceFile);
    return {
      file: sourceFile,
      width: width || undefined,
      height: height || undefined,
    };
  }
}
