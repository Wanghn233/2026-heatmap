import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { itemComments, itemReactions, mediaAssets, memos } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";
import { deleteR2Object, type BucketType } from "@/lib/r2";

const updateMemoSchema = z.object({
  title: z.string().trim().max(120).nullable().optional(),
  content: z.string().trim().min(1).optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
  memoDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .or(z.literal("")),
  locationName: z.string().trim().max(120).nullable().optional(),
  locationLat: z.number().min(-90).max(90).nullable().optional(),
  locationLng: z.number().min(-180).max(180).nullable().optional(),
  isPinned: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  isPublic: z.boolean().optional(),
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
  const memoId = Number(id);
  if (!Number.isInteger(memoId) || memoId <= 0) {
    return NextResponse.json({ error: "无效的备忘录 ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateMemoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (d.title !== undefined) updates.title = d.title || null;
    if (d.content !== undefined) updates.content = d.content;
    if (d.tags !== undefined) updates.tags = d.tags;
    if (d.memoDate !== undefined) {
      updates.memoDate = d.memoDate && d.memoDate.trim() ? d.memoDate.trim() : null;
    }
    if (d.locationName !== undefined) updates.locationName = d.locationName || null;
    if (d.locationLat !== undefined) updates.locationLat = d.locationLat ?? null;
    if (d.locationLng !== undefined) updates.locationLng = d.locationLng ?? null;
    if (d.isPinned !== undefined) updates.isPinned = d.isPinned;
    if (d.isArchived !== undefined) updates.isArchived = d.isArchived;
    if (d.isPublic !== undefined) updates.isPublic = d.isPublic;

    const db = getDb();
    const [updated] = await db
      .update(memos)
      .set(updates)
      .where(eq(memos.id, memoId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "备忘录不存在" }, { status: 404 });
    }

    return NextResponse.json({ memo: updated });
  } catch (error) {
    console.error("Memos PATCH error:", error);
    return NextResponse.json({ error: "更新备忘录失败" }, { status: 500 });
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
  const memoId = Number(id);
  if (!Number.isInteger(memoId) || memoId <= 0) {
    return NextResponse.json({ error: "无效的备忘录 ID" }, { status: 400 });
  }

  try {
    const db = getDb();
    const linked = await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.memoId, memoId));

    const deleted = await db
      .delete(memos)
      .where(eq(memos.id, memoId))
      .returning({ id: memos.id });

    if (deleted.length === 0) {
      return NextResponse.json({ error: "备忘录不存在" }, { status: 404 });
    }

    await Promise.all([
      db
        .delete(itemReactions)
        .where(
          and(
            eq(itemReactions.targetType, "memo"),
            eq(itemReactions.targetId, memoId),
          ),
        )
        .catch(() => {}),
      db
        .delete(itemComments)
        .where(
          and(
            eq(itemComments.targetType, "memo"),
            eq(itemComments.targetId, memoId),
          ),
        )
        .catch(() => {}),
      linked.length > 0
        ? db
            .delete(mediaAssets)
            .where(inArray(mediaAssets.id, linked.map((a) => a.id)))
        : Promise.resolve(),
      ...linked.map((asset) =>
        deleteR2Object(asset.bucketType as BucketType, asset.objectKey),
      ),
    ]);

    return NextResponse.json({ success: true, id: memoId });
  } catch (error) {
    console.error("Memos DELETE error:", error);
    return NextResponse.json({ error: "删除备忘录失败" }, { status: 500 });
  }
}
