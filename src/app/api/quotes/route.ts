import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { vendorQuotes } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";

const createQuoteSchema = z.object({
  category: z.string().trim().min(1, "请输入比价品类").max(60),
  vendorName: z.string().trim().min(1, "请输入商家名称").max(100),
  contactInfo: z.string().trim().max(200).nullable().optional(),
  quotedAmount: z.number().min(0).nullable().optional(),
  specsText: z.string().trim().max(500).nullable().optional(),
  prosCons: z.string().trim().max(500).nullable().optional(),
  status: z.enum(["comparing", "selected", "rejected"]).default("comparing"),
});

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ quotes: [], dbReady: false });
  }

  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(vendorQuotes)
      .orderBy(desc(vendorQuotes.updatedAt), desc(vendorQuotes.id));
    return NextResponse.json({ quotes: rows, dbReady: true });
  } catch (error) {
    console.error("Quotes GET error:", error);
    return NextResponse.json({ error: "读取商家比价失败" }, { status: 500 });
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
    const parsed = createQuoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const db = getDb();
    const [created] = await db
      .insert(vendorQuotes)
      .values({
        category: d.category,
        vendorName: d.vendorName,
        contactInfo: d.contactInfo || null,
        quotedAmount: d.quotedAmount != null ? d.quotedAmount.toFixed(2) : null,
        specs: d.specsText ? { summary: d.specsText } : {},
        prosCons: d.prosCons || null,
        status: d.status,
      })
      .returning();

    return NextResponse.json({ quote: created }, { status: 201 });
  } catch (error) {
    console.error("Quotes POST error:", error);
    return NextResponse.json({ error: "新增比价记录失败" }, { status: 500 });
  }
}
