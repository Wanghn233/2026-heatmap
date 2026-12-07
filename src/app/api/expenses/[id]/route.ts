import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { expenses } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";

const updateExpenseSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  category: z.string().trim().min(1).max(40).optional(),
  budgetAmount: z.number().min(0).optional(),
  paidAmount: z.number().min(0).optional(),
  pendingAmount: z.number().min(0).optional(),
  paymentStatus: z.enum(["planned", "deposit_paid", "fully_paid"]).optional(),
  vendorName: z.string().trim().max(80).nullable().optional(),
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
  const expenseId = Number(id);
  if (!Number.isInteger(expenseId) || expenseId <= 0) {
    return NextResponse.json({ error: "无效的账目 ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateExpenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "参数无效" }, { status: 400 });
    }

    const d = parsed.data;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (d.title !== undefined) updates.title = d.title;
    if (d.category !== undefined) updates.category = d.category;
    if (d.budgetAmount !== undefined) updates.budgetAmount = d.budgetAmount.toFixed(2);
    if (d.paidAmount !== undefined) updates.paidAmount = d.paidAmount.toFixed(2);
    if (d.pendingAmount !== undefined) updates.pendingAmount = d.pendingAmount.toFixed(2);
    if (d.paymentStatus !== undefined) updates.paymentStatus = d.paymentStatus;
    if (d.vendorName !== undefined) updates.vendorName = d.vendorName || null;
    if (d.notes !== undefined) updates.notes = d.notes || null;

    const db = getDb();
    const [updated] = await db
      .update(expenses)
      .set(updates)
      .where(eq(expenses.id, expenseId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "账目不存在" }, { status: 404 });
    }
    return NextResponse.json({ expense: updated });
  } catch (error) {
    console.error("Expenses PATCH error:", error);
    return NextResponse.json({ error: "更新账目失败" }, { status: 500 });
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
  const expenseId = Number(id);
  if (!Number.isInteger(expenseId) || expenseId <= 0) {
    return NextResponse.json({ error: "无效的账目 ID" }, { status: 400 });
  }

  try {
    const db = getDb();
    await db.delete(expenses).where(eq(expenses.id, expenseId));
    return NextResponse.json({ success: true, id: expenseId });
  } catch (error) {
    console.error("Expenses DELETE error:", error);
    return NextResponse.json({ error: "删除账目失败" }, { status: 500 });
  }
}
