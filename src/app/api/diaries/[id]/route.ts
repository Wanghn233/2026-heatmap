import { eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { diaryEntries, mediaAssets } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";
import { deleteR2Object, type BucketType } from "@/lib/r2";

const updateDiarySchema = z.object({
  title: z.string().trim().min(1, "请输入日记标题").max(120).optional(),
  content: z.string().trim().min(1, "请输入日记正文").optional(),
  entryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD")
    .optional(),
  stageId: z.number().int().positive().nullable().optional(),
  roomId: z.number().int().positive().nullable().optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
  locationName: z.string().trim().max(120).nullable().optional(),
  locationLat: z.number().min(-90).max(90).nullable().optional(),
  locationLng: z.number().min(-180).max(180).nullable().optional(),
  isPublic: z.boolean().optional(),
  mediaIds: z.array(z.number().int().positive()).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  const { id } = await context.params;
  const diaryId = Number(id);
  if (!Number.isInteger(diaryId) || diaryId <= 0) {
    return NextResponse.json({ error: "无效的日记 ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateDiarySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (d.title !== undefined) updates.title = d.title;
    if (d.content !== undefined) updates.content = d.content;
    if (d.entryDate !== undefined) updates.entryDate = d.entryDate;
    if (d.stageId !== undefined) updates.stageId = d.stageId;
    if (d.roomId !== undefined) updates.roomId = d.roomId;
    if (d.tags !== undefined) updates.tags = d.tags;
    if (d.locationName !== undefined) updates.locationName = d.locationName || null;
    if (d.locationLat !== undefined) updates.locationLat = d.locationLat ?? null;
    if (d.locationLng !== undefined) updates.locationLng = d.locationLng ?? null;
    if (d.isPublic !== undefined) updates.isPublic = d.isPublic;
    if (d.mediaIds !== undefined) updates.coverMediaId = d.mediaIds[0] ?? null;

    const db = getDb();
    const [updated] = await db
      .update(diaryEntries)
      .set(updates)
      .where(eq(diaryEntries.id, diaryId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "日记不存在" }, { status: 404 });
    }

    if (d.mediaIds !== undefined) {
      const existingAssets = await db
        .select()
        .from(mediaAssets)
        .where(eq(mediaAssets.diaryId, diaryId));

      const keepSet = new Set(d.mediaIds);
      const removedAssets = existingAssets.filter((a) => !keepSet.has(a.id));

      if (removedAssets.length > 0) {
        await Promise.all([
          db
            .delete(mediaAssets)
            .where(inArray(mediaAssets.id, removedAssets.map((a) => a.id))),
          ...removedAssets.map((asset) =>
            deleteR2Object(asset.bucketType as BucketType, asset.objectKey),
          ),
        ]);
      }

      if (d.mediaIds.length > 0) {
        await db
          .update(mediaAssets)
          .set({
            diaryId,
            stageId: updated.stageId,
            roomId: updated.roomId,
          })
          .where(inArray(mediaAssets.id, d.mediaIds));
      }
    }

    return NextResponse.json({ diary: updated });
  } catch (error) {
    console.error("Diaries PATCH error:", error);
    return NextResponse.json({ error: "更新日记失败" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  const { id } = await context.params;
  const diaryId = Number(id);
  if (!Number.isInteger(diaryId) || diaryId <= 0) {
    return NextResponse.json({ error: "无效的日记 ID" }, { status: 400 });
  }

  try {
    const db = getDb();
    const linked = await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.diaryId, diaryId));

    const deleted = await db
      .delete(diaryEntries)
      .where(eq(diaryEntries.id, diaryId))
      .returning({ id: diaryEntries.id });

    if (deleted.length === 0) {
      return NextResponse.json({ error: "日记不存在" }, { status: 404 });
    }

    if (linked.length > 0) {
      await Promise.all([
        db
          .delete(mediaAssets)
          .where(inArray(mediaAssets.id, linked.map((a) => a.id))),
        ...linked.map((asset) =>
          deleteR2Object(asset.bucketType as BucketType, asset.objectKey),
        ),
      ]);
    }

    return NextResponse.json({ success: true, id: diaryId });
  } catch (error) {
    console.error("Diaries DELETE error:", error);
    return NextResponse.json({ error: "删除日记失败" }, { status: 500 });
  }
}
