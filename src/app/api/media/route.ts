import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { mediaAssets } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";
import { getPublicAssetUrl } from "@/lib/r2";

const createMediaSchema = z.object({
  bucketType: z.enum(["public", "private"]),
  objectKey: z.string().min(1),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive(),
  width: z.number().int().positive().nullable().optional(),
  height: z.number().int().positive().nullable().optional(),
  category: z.enum([
    "site_photo",
    "hidden_work",
    "contract",
    "memo_image",
    "meal_photo",
    "model_3d",
  ]),
  caption: z.string().max(200).nullable().optional(),
  diaryId: z.number().int().positive().nullable().optional(),
  stageId: z.number().int().positive().nullable().optional(),
  roomId: z.number().int().positive().nullable().optional(),
  isPublic: z.boolean().default(false),
});

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const parsed = createMediaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "图片信息不合法" },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const db = getDb();
    const [created] = await db
      .insert(mediaAssets)
      .values({
        bucketType: d.bucketType,
        objectKey: d.objectKey,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        width: d.width ?? null,
        height: d.height ?? null,
        category: d.category,
        caption: d.caption ?? null,
        diaryId: d.diaryId ?? null,
        stageId: d.stageId ?? null,
        roomId: d.roomId ?? null,
        isPublic: d.bucketType === "public" && d.isPublic,
      })
      .returning();

    return NextResponse.json(
      {
        media: {
          ...created,
          url:
            created.bucketType === "public"
              ? getPublicAssetUrl(created.objectKey)
              : `/api/media/${created.id}/signed-url`,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Media POST error:", error);
    return NextResponse.json({ error: "保存图片记录失败" }, { status: 500 });
  }
}
