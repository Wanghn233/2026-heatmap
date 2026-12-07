import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { expenses } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";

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
  notes: z.string().trim().max(400).nullable().optional(),
});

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
    return NextResponse.json({ expenses: rows, dbReady: true });
  } catch (error) {
    console.error("Expenses GET error:", error);
    return NextResponse.json({ error: "读取账目失败" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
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
    const db = getDb();
    const [created] = await db
      .insert(expenses)
      .values({
        title: d.title,
        category: d.category,
        stageId: d.stageId ?? null,
        roomId: d.roomId ?? null,
        budgetAmount: d.budgetAmount.toFixed(2),
        paidAmount: d.paidAmount.toFixed(2),
        pendingAmount: d.pendingAmount.toFixed(2),
        paymentStatus: d.paymentStatus,
        vendorName: d.vendorName || null,
        paidAt: d.paidAt && d.paidAt.trim() ? d.paidAt.trim() : null,
        notes: d.notes || null,
      })
      .returning();

    return NextResponse.json({ expense: created }, { status: 201 });
  } catch (error) {
    console.error("Expenses POST error:", error);
    return NextResponse.json({ error: "新增账目失败" }, { status: 500 });
  }
}
