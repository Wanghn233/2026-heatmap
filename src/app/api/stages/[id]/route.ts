import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { stages } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";

const ymdOrEmpty = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD")
  .nullable()
  .optional()
  .or(z.literal(""));

const updateStageSchema = z.object({
  name: z.string().trim().min(1, "请输入工序名称").max(80).optional(),
  track: z.enum(["construction", "procurement"]).optional(),
  status: z.enum(["pending", "in_progress", "completed", "delayed"]).optional(),
  plannedStart: ymdOrEmpty,
  plannedEnd: ymdOrEmpty,
  actualStart: ymdOrEmpty,
  actualEnd: ymdOrEmpty,
  progress: z.number().int().min(0).max(100).optional(),
  sortOrder: z.number().int().optional(),
  isPublic: z.boolean().optional(),
});

const toNullableDate = (v: string | null | undefined) =>
  v && v.trim() ? v.trim() : null;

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
  const stageId = Number(id);
  if (!Number.isInteger(stageId) || stageId <= 0) {
    return NextResponse.json({ error: "无效的工序 ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateStageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (d.name !== undefined) updates.name = d.name;
    if (d.track !== undefined) updates.track = d.track;
    if (d.status !== undefined) updates.status = d.status;
    if (d.plannedStart !== undefined) updates.plannedStart = toNullableDate(d.plannedStart);
    if (d.plannedEnd !== undefined) updates.plannedEnd = toNullableDate(d.plannedEnd);
    if (d.actualStart !== undefined) updates.actualStart = toNullableDate(d.actualStart);
    if (d.actualEnd !== undefined) updates.actualEnd = toNullableDate(d.actualEnd);
    if (d.progress !== undefined) updates.progress = d.progress;
    if (d.sortOrder !== undefined) updates.sortOrder = d.sortOrder;
    if (d.isPublic !== undefined) updates.isPublic = d.isPublic;

    const db = getDb();
    const [updated] = await db
      .update(stages)
      .set(updates)
      .where(eq(stages.id, stageId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "工序不存在" }, { status: 404 });
    }

    return NextResponse.json({ stage: updated });
  } catch (error) {
    console.error("Stages PATCH error:", error);
    return NextResponse.json({ error: "更新工序失败" }, { status: 500 });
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
  const stageId = Number(id);
  if (!Number.isInteger(stageId) || stageId <= 0) {
    return NextResponse.json({ error: "无效的工序 ID" }, { status: 400 });
  }

  try {
    const db = getDb();
    const deleted = await db
      .delete(stages)
      .where(eq(stages.id, stageId))
      .returning({ id: stages.id });

    if (deleted.length === 0) {
      return NextResponse.json({ error: "工序不存在" }, { status: 404 });
    }

    return NextResponse.json({ success: true, id: stageId });
  } catch (error) {
    console.error("Stages DELETE error:", error);
    return NextResponse.json({ error: "删除工序失败" }, { status: 500 });
  }
}
