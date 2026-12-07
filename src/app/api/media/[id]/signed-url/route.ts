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
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isDatabaseConfigured() || !isR2Configured()) {
    return NextResponse.json(
      { error: "数据库或 R2 尚未配置" },
      { status: 503 },
    );
  }

  const { id } = await context.params;
  const mediaId = Number(id);
  if (!Number.isInteger(mediaId) || mediaId <= 0) {
    return NextResponse.json({ error: "无效的媒体 ID" }, { status: 400 });
  }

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
    return NextResponse.json({
      url: getPublicAssetUrl(asset.objectKey),
      expiresIn: null,
    });
  }

  const authed = await isAdminAuthenticated();
  if (!authed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = await createPresignedReadUrl({
    bucketType: "private",
    objectKey: asset.objectKey,
    expiresInSeconds: 300,
  });

  return NextResponse.json({ url, expiresIn: 300 });
}
