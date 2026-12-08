import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export type BucketType = "public" | "private";
export type MediaCategory =
  | "site_photo"
  | "hidden_work"
  | "contract"
  | "memo_image"
  | "meal_photo"
  | "model_3d";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/avif",
  "application/pdf",
  "model/gltf-binary",
]);

const MAX_SIZE_BY_PREFIX: Record<string, number> = {
  "image/": 15 * 1024 * 1024, // 15 MB
  "application/pdf": 30 * 1024 * 1024, // 30 MB
  "model/gltf-binary": 50 * 1024 * 1024, // 50 MB (Phase 5 GLB)
};

let cachedClient: S3Client | null = null;

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_PUBLIC_BUCKET &&
      process.env.R2_PRIVATE_BUCKET,
  );
}

function getR2Client(): S3Client {
  if (!cachedClient) {
    const accountId = process.env.R2_ACCOUNT_ID?.trim();
    const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();

    if (!accountId || !accessKeyId || !secretAccessKey) {
      throw new Error("Cloudflare R2 credentials are not configured.");
    }

    cachedClient = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }
  return cachedClient;
}

export function getBucketName(bucketType: BucketType): string {
  const bucket =
    bucketType === "public"
      ? process.env.R2_PUBLIC_BUCKET?.trim()
      : process.env.R2_PRIVATE_BUCKET?.trim();

  if (!bucket) {
    throw new Error(`R2 ${bucketType} bucket is not configured.`);
  }
  return bucket;
}

export function getPublicAssetUrl(objectKey: string): string {
  const baseUrl = (process.env.R2_PUBLIC_URL ?? "").replace(/\/+$/, "");
  return `${baseUrl}/${objectKey.replace(/^\/+/, "")}`;
}

export function validateUploadRequest(mimeType: string, sizeBytes: number) {
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return { valid: false as const, error: `不支持的文件类型：${mimeType}` };
  }
  const limit =
    mimeType.startsWith("image/")
      ? MAX_SIZE_BY_PREFIX["image/"]
      : (MAX_SIZE_BY_PREFIX[mimeType] ?? 15 * 1024 * 1024);

  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > limit) {
    return {
      valid: false as const,
      error: `文件大小超出限制（最大 ${Math.round(limit / 1024 / 1024)} MB）`,
    };
  }
  return { valid: true as const };
}

export function buildObjectKey(category: MediaCategory, filename: string): string {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const ext = filename.includes(".")
    ? filename.split(".").pop()!.toLowerCase().replace(/[^a-z0-9]/g, "")
    : "bin";
  const rand = crypto.randomUUID().slice(0, 8);
  return `${category}/${yyyy}/${mm}/${Date.now()}-${rand}.${ext || "bin"}`;
}

export async function createPresignedUploadUrl(params: {
  bucketType: BucketType;
  objectKey: string;
  mimeType: string;
  sizeBytes: number;
}): Promise<string> {
  const client = getR2Client();
  const command = new PutObjectCommand({
    Bucket: getBucketName(params.bucketType),
    Key: params.objectKey,
    ContentType: params.mimeType,
    ContentLength: params.sizeBytes,
    CacheControl:
      params.bucketType === "public"
        ? "public, max-age=31536000, immutable"
        : "private, no-store",
  });
  return getSignedUrl(client, command, { expiresIn: 60 * 5 });
}

export async function createPresignedReadUrl(params: {
  bucketType: BucketType;
  objectKey: string;
  expiresInSeconds?: number;
}): Promise<string> {
  const client = getR2Client();
  const command = new GetObjectCommand({
    Bucket: getBucketName(params.bucketType),
    Key: params.objectKey,
  });
  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? 60 * 5,
  });
}

export async function deleteR2Object(
  bucketType: BucketType,
  objectKey: string,
): Promise<void> {
  if (!isR2Configured()) return;
  try {
    const client = getR2Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: getBucketName(bucketType),
        Key: objectKey,
      }),
    );
  } catch (err) {
    console.warn("Failed to delete R2 object:", objectKey, err);
  }
}
