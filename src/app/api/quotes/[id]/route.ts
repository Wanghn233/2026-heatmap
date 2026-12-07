import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { expenses, vendorQuotes } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";

const updateQuoteSchema = z.object({
  category: z.string().trim().min(1).max(60).optional(),
  vendorName: z.string().trim().min(1).max(100).optional(),
  contactInfo: z.string().trim().max(200).nullable().optional(),
  quotedAmount: z.number().min(0).nullable().optional(),
  specsText: z.string().trim().max(500).nullable().optional(),
  prosCons: z.string().trim().max(500).nullable().optional(),
  status: z.enum(["comparing", "selected", "rejected"]).optional(),
  convertToExpense: z.boolean().optional(),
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
  const quoteId = Number(id);
  if (!Number.isInteger(quoteId) || quoteId <= 0) {
    return NextResponse.json({ error: "无效的比价 ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateQuoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "参数无效" }, { status: 400 });
    }

    const d = parsed.data;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (d.category !== undefined) updates.category = d.category;
    if (d.vendorName !== undefined) updates.vendorName = d.vendorName;
    if (d.contactInfo !== undefined) updates.contactInfo = d.contactInfo || null;
    if (d.quotedAmount !== undefined) {
      updates.quotedAmount = d.quotedAmount != null ? d.quotedAmount.toFixed(2) : null;
    }
    if (d.specsText !== undefined) {
      updates.specs = d.specsText ? { summary: d.specsText } : {};
    }
    if (d.prosCons !== undefined) updates.prosCons = d.prosCons || null;
    if (d.status !== undefined) updates.status = d.status;

    const db = getDb();
    const [updated] = await db
      .update(vendorQuotes)
      .set(updates)
      .where(eq(vendorQuotes.id, quoteId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "比价记录不存在" }, { status: 404 });
    }

    // 中标一键转入预算账目
    if (d.convertToExpense) {
      const amount = Number(updated.quotedAmount ?? 0);
      await db.insert(expenses).values({
        title: `${updated.category}（${updated.vendorName}）`,
        category: updated.category,
        quoteId: updated.id,
        budgetAmount: amount.toFixed(2),
        paidAmount: "0.00",
        pendingAmount: amount.toFixed(2),
        paymentStatus: "planned",
        vendorName: updated.vendorName,
        notes: updated.prosCons ?? null,
      });
    }

    return NextResponse.json({ quote: updated });
  } catch (error) {
    console.error("Quotes PATCH error:", error);
    return NextResponse.json({ error: "更新比价失败" }, { status: 500 });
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
  const quoteId = Number(id);
  if (!Number.isInteger(quoteId) || quoteId <= 0) {
    return NextResponse.json({ error: "无效的比价 ID" }, { status: 400 });
  }

  try {
    const db = getDb();
    await db.delete(vendorQuotes).where(eq(vendorQuotes.id, quoteId));
    return NextResponse.json({ success: true, id: quoteId });
  } catch (error) {
    console.error("Quotes DELETE error:", error);
    return NextResponse.json({ error: "删除比价失败" }, { status: 500 });
  }
}
