import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import { mediaAssets } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  createPresignedReadUrl,
  getPublicAssetUrl,
  isR2Configured,
} from "@/lib/r2";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isDatabaseConfigured() || !isR2Configured()) {
    return NextResponse.json(
      { error: "存储服务尚未配置" },
      { status: 503 },
    );
  }

  const { id } = await context.params;
  const mediaId = Number(id);
  if (!Number.isInteger(mediaId) || mediaId <= 0) {
    return NextResponse.json({ error: "无效的媒体 ID" }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const rawRedirect = searchParams.get("raw") === "1";

  const db = getDb();
  const [asset] = await db
    .select()
    .from(mediaAssets)
    .where(eq(mediaAssets.id, mediaId))
    .limit(1);

  if (!asset) {
    return NextResponse.json({ error: "资源不存在" }, { status: 404 });
  }

  if (asset.bucketType === "public" && asset.isPublic) {
    const publicUrl = getPublicAssetUrl(asset.objectKey);
    if (rawRedirect) return NextResponse.redirect(publicUrl);
    return NextResponse.json({ url: publicUrl, expiresIn: null });
  }

  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const bucketType = asset.bucketType === "public" ? "public" : "private";
  const url = await createPresignedReadUrl({
    bucketType,
    objectKey: asset.objectKey,
    expiresInSeconds: 300,
  });

  if (rawRedirect) return NextResponse.redirect(url);
  return NextResponse.json({ url, expiresIn: 300 });
}
