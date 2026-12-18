import { eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import {
  expenses,
  mediaAssets,
  type ExpensePaymentStage,
} from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";
import { getPublicAssetUrl } from "@/lib/r2";

const paymentStageSchema = z.object({
  id: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1).max(40),
  amount: z.number().min(0),
  paidAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .or(z.literal(""))
    .default(""),
  status: z.enum(["paid", "planned"]).default("paid"),
  note: z.string().trim().max(120).optional(),
});

const updateExpenseSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  category: z.string().trim().min(1).max(40).optional(),
  budgetAmount: z.number().min(0).optional(),
  paidAmount: z.number().min(0).optional(),
  pendingAmount: z.number().min(0).optional(),
  paymentStatus: z.enum(["planned", "deposit_paid", "fully_paid"]).optional(),
  vendorName: z.string().trim().max(80).nullable().optional(),
  paidAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .or(z.literal("")),
  payments: z.array(paymentStageSchema).max(20).optional(),
  notes: z.string().trim().max(400).nullable().optional(),
  mediaIds: z.array(z.number().int().positive()).max(18).optional(),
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
    const db = getDb();
    const [existing] = await db
      .select()
      .from(expenses)
      .where(eq(expenses.id, expenseId))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "账目不存在" }, { status: 404 });
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (d.title !== undefined) updates.title = d.title;
    if (d.category !== undefined) updates.category = d.category;
    if (d.vendorName !== undefined) updates.vendorName = d.vendorName || null;
    if (d.notes !== undefined) updates.notes = d.notes || null;

    if (d.payments !== undefined) {
      const payments: ExpensePaymentStage[] = d.payments;
      updates.payments = payments;
      if (payments.length > 0) {
        const paidSum = payments
          .filter((p) => p.status === "paid")
          .reduce((s, p) => s + p.amount, 0);
        const totalFromStages = payments.reduce((s, p) => s + p.amount, 0);
        const budget =
          d.budgetAmount !== undefined
            ? d.budgetAmount
            : Number(existing.budgetAmount ?? 0);
        const effectiveBudget =
          budget > 0 ? budget : Math.max(totalFromStages, paidSum);
        const pending = Math.max(effectiveBudget - paidSum, 0);
        const status =
          paidSum <= 0
            ? "planned"
            : effectiveBudget > 0 && paidSum >= effectiveBudget
              ? "fully_paid"
              : "deposit_paid";
        const paidDates = payments
          .filter((p) => p.status === "paid" && p.paidAt)
          .map((p) => p.paidAt)
          .sort();

        updates.budgetAmount = effectiveBudget.toFixed(2);
        updates.paidAmount = paidSum.toFixed(2);
        updates.pendingAmount = pending.toFixed(2);
        updates.paymentStatus = status;
        updates.paidAt = paidDates[paidDates.length - 1] ?? existing.paidAt;
      } else {
        if (d.budgetAmount !== undefined) {
          updates.budgetAmount = d.budgetAmount.toFixed(2);
        }
        if (d.paidAmount !== undefined) {
          updates.paidAmount = d.paidAmount.toFixed(2);
        }
        if (d.pendingAmount !== undefined) {
          updates.pendingAmount = d.pendingAmount.toFixed(2);
        }
        if (d.paymentStatus !== undefined) {
          updates.paymentStatus = d.paymentStatus;
        }
        if (d.paidAt !== undefined) {
          updates.paidAt = d.paidAt && d.paidAt.trim() ? d.paidAt.trim() : null;
        }
      }
    } else {
      if (d.budgetAmount !== undefined) {
        updates.budgetAmount = d.budgetAmount.toFixed(2);
      }
      if (d.paidAmount !== undefined) {
        updates.paidAmount = d.paidAmount.toFixed(2);
      }
      if (d.pendingAmount !== undefined) {
        updates.pendingAmount = d.pendingAmount.toFixed(2);
      }
      if (d.paymentStatus !== undefined) {
        updates.paymentStatus = d.paymentStatus;
      }
      if (d.paidAt !== undefined) {
        updates.paidAt = d.paidAt && d.paidAt.trim() ? d.paidAt.trim() : null;
      }
    }

    const [updated] = await db
      .update(expenses)
      .set(updates)
      .where(eq(expenses.id, expenseId))
      .returning();

    if (d.mediaIds !== undefined) {
      await db
        .update(mediaAssets)
        .set({ expenseId: null })
        .where(eq(mediaAssets.expenseId, expenseId));
      if (d.mediaIds.length > 0) {
        await db
          .update(mediaAssets)
          .set({ expenseId })
          .where(inArray(mediaAssets.id, d.mediaIds));
      }
    }

    const attached = await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.expenseId, expenseId));

    return NextResponse.json({
      expense: {
        ...updated,
        payments: Array.isArray(updated.payments) ? updated.payments : [],
        images: attached.map((a) => ({
          id: a.id,
          url:
            a.bucketType === "public"
              ? getPublicAssetUrl(a.objectKey)
              : `/api/media/${a.id}/signed-url?raw=1`,
        })),
      },
    });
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
    await db
      .update(mediaAssets)
      .set({ expenseId: null })
      .where(eq(mediaAssets.expenseId, expenseId));
    await db.delete(expenses).where(eq(expenses.id, expenseId));
    return NextResponse.json({ success: true, id: expenseId });
  } catch (error) {
    console.error("Expenses DELETE error:", error);
    return NextResponse.json({ error: "删除账目失败" }, { status: 500 });
  }
}
