import { asc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { checklists, stages } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";

const createChecklistSchema = z.object({
  stageId: z.number().int().positive("请选择所属装修阶段"),
  title: z.string().trim().min(1, "请输入验收项内容").max(160),
  notes: z.string().trim().max(400).nullable().optional(),
});

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ checklists: [], dbReady: false });
  }

  try {
    const db = getDb();
    const [rows, allStages] = await Promise.all([
      db
        .select()
        .from(checklists)
        .orderBy(asc(checklists.stageId), asc(checklists.sortOrder), asc(checklists.id)),
      db.select().from(stages),
    ]);
    const stageMap = new Map(allStages.map((s) => [s.id, s.name]));
    return NextResponse.json({
      checklists: rows.map((r) => ({
        ...r,
        stageName: stageMap.get(r.stageId) ?? "未分组",
      })),
      dbReady: true,
    });
  } catch (error) {
    console.error("Checklists GET error:", error);
    return NextResponse.json({ error: "读取验收清单失败" }, { status: 500 });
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
    const parsed = createChecklistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const db = getDb();
    const [created] = await db
      .insert(checklists)
      .values({
        stageId: parsed.data.stageId,
        title: parsed.data.title,
        notes: parsed.data.notes || null,
      })
      .returning();

    return NextResponse.json({ checklist: created }, { status: 201 });
  } catch (error) {
    console.error("Checklists POST error:", error);
    return NextResponse.json({ error: "新增验收项失败" }, { status: 500 });
  }
}
