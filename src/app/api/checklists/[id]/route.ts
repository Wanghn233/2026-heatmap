import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { checklists } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";

const updateChecklistSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  status: z.enum(["pending", "passed", "issue"]).optional(),
  notes: z.string().trim().max(400).nullable().optional(),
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
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return NextResponse.json({ error: "无效的验收项 ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateChecklistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "参数无效" }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};
    if (parsed.data.title !== undefined) updates.title = parsed.data.title;
    if (parsed.data.status !== undefined) {
      updates.status = parsed.data.status;
      updates.checkedAt = parsed.data.status === "passed" ? new Date() : null;
    }
    if (parsed.data.notes !== undefined) updates.notes = parsed.data.notes || null;

    const db = getDb();
    const [updated] = await db
      .update(checklists)
      .set(updates)
      .where(eq(checklists.id, itemId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "验收项不存在" }, { status: 404 });
    }
    return NextResponse.json({ checklist: updated });
  } catch (error) {
    console.error("Checklists PATCH error:", error);
    return NextResponse.json({ error: "更新验收项失败" }, { status: 500 });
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
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return NextResponse.json({ error: "无效的验收项 ID" }, { status: 400 });
  }

  try {
    const db = getDb();
    await db.delete(checklists).where(eq(checklists.id, itemId));
    return NextResponse.json({ success: true, id: itemId });
  } catch (error) {
    console.error("Checklists DELETE error:", error);
    return NextResponse.json({ error: "删除验收项失败" }, { status: 500 });
  }
}
