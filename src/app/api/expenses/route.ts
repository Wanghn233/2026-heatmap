import { desc, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import {
  expenses,
  mediaAssets,
  type ExpensePaymentStage,
} from "@/db/schema";
import { getSessionUser, isAdminAuthenticated } from "@/lib/auth";
import { applyPetAction } from "@/lib/pet";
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

const createExpenseSchema = z.object({
  title: z.string().trim().min(1, "请输入项目名称").max(120),
  category: z.string().trim().min(1).max(40).default("硬装基装"),
  stageId: z.number().int().positive().nullable().optional(),
  roomId: z.number().int().positive().nullable().optional(),
  budgetAmount: z.number().min(0).default(0),
  paidAmount: z.number().min(0).default(0),
  pendingAmount: z.number().min(0).default(0),
  paymentStatus: z
    .enum(["planned", "deposit_paid", "fully_paid"])
    .default("planned"),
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

function summarizePayments(
  payments: ExpensePaymentStage[],
  fallbackBudget: number,
  fallbackPaid: number,
  fallbackPending: number,
  fallbackStatus: "planned" | "deposit_paid" | "fully_paid",
  fallbackPaidAt: string | null,
) {
  if (payments.length === 0) {
    return {
      budgetAmount: fallbackBudget,
      paidAmount: fallbackPaid,
      pendingAmount: fallbackPending,
      paymentStatus: fallbackStatus,
      paidAt: fallbackPaidAt,
    };
  }

  const paidSum = payments
    .filter((p) => p.status === "paid")
    .reduce((s, p) => s + p.amount, 0);
  const totalFromStages = payments.reduce((s, p) => s + p.amount, 0);
  const budgetAmount =
    fallbackBudget > 0 ? fallbackBudget : Math.max(totalFromStages, paidSum);
  const pendingAmount = Math.max(budgetAmount - paidSum, 0);
  const paymentStatus: "planned" | "deposit_paid" | "fully_paid" =
    paidSum <= 0
      ? "planned"
      : budgetAmount > 0 && paidSum >= budgetAmount
        ? "fully_paid"
        : "deposit_paid";

  const paidDates = payments
    .filter((p) => p.status === "paid" && p.paidAt)
    .map((p) => p.paidAt)
    .sort();
  const latestPaidAt = paidDates[paidDates.length - 1] ?? fallbackPaidAt;

  return {
    budgetAmount,
    paidAmount: paidSum,
    pendingAmount,
    paymentStatus,
    paidAt: latestPaidAt,
  };
}

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ expenses: [], dbReady: false });
  }

  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(expenses)
      .orderBy(desc(expenses.updatedAt), desc(expenses.id));

    const expenseIds = rows.map((r) => r.id);
    const attached =
      expenseIds.length > 0
        ? await db
            .select()
            .from(mediaAssets)
            .where(inArray(mediaAssets.expenseId, expenseIds))
        : [];

    const imagesByExpense = new Map<number, { id: number; url: string }[]>();
    for (const a of attached) {
      if (!a.expenseId) continue;
      const list = imagesByExpense.get(a.expenseId) ?? [];
      list.push({
        id: a.id,
        url:
          a.bucketType === "public"
            ? getPublicAssetUrl(a.objectKey)
            : `/api/media/${a.id}/signed-url?raw=1`,
      });
      imagesByExpense.set(a.expenseId, list);
    }

    return NextResponse.json({
      expenses: rows.map((row) => ({
        ...row,
        payments: Array.isArray(row.payments) ? row.payments : [],
        images: imagesByExpense.get(row.id) ?? [],
      })),
      dbReady: true,
    });
  } catch (error) {
    console.error("Expenses GET error:", error);
    return NextResponse.json({ error: "读取账目失败" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const parsed = createExpenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const payments: ExpensePaymentStage[] = d.payments ?? [];
    const summary = summarizePayments(
      payments,
      d.budgetAmount,
      d.paidAmount,
      d.pendingAmount,
      d.paymentStatus,
      d.paidAt && d.paidAt.trim() ? d.paidAt.trim() : null,
    );

    const db = getDb();
    const [created] = await db
      .insert(expenses)
      .values({
        title: d.title,
        category: d.category,
        stageId: d.stageId ?? null,
        roomId: d.roomId ?? null,
        budgetAmount: summary.budgetAmount.toFixed(2),
        paidAmount: summary.paidAmount.toFixed(2),
        pendingAmount: summary.pendingAmount.toFixed(2),
        paymentStatus: summary.paymentStatus,
        vendorName: d.vendorName || null,
        paidAt: summary.paidAt,
        payments,
        notes: d.notes || null,
      })
      .returning();

    const ids = d.mediaIds ?? [];
    if (ids.length > 0) {
      await db
        .update(mediaAssets)
        .set({ expenseId: created.id })
        .where(inArray(mediaAssets.id, ids));
    }

    await applyPetAction({
      userId: user.userId,
      action: "expense",
    }).catch((err) => console.error("Pet expense hook error:", err));

    return NextResponse.json(
      {
        expense: {
          ...created,
          payments,
          images: ids.map((id) => ({
            id,
            url: `/api/media/${id}/signed-url?raw=1`,
          })),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Expenses POST error:", error);
    return NextResponse.json({ error: "新增账目失败" }, { status: 500 });
  }
}
