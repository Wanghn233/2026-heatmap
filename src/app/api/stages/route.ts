import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { ensureDefaultStages } from "@/db/defaults";
import { stages } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";

const ymdOrEmpty = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD")
  .nullable()
  .optional()
  .or(z.literal(""));

const createStageSchema = z.object({
  name: z.string().trim().min(1, "请输入工序名称").max(80),
  track: z.enum(["construction", "procurement"]).default("construction"),
  status: z
    .enum(["pending", "in_progress", "completed", "delayed"])
    .default("pending"),
  plannedStart: ymdOrEmpty,
  plannedEnd: ymdOrEmpty,
  actualStart: ymdOrEmpty,
  actualEnd: ymdOrEmpty,
  progress: z.number().int().min(0).max(100).default(0),
  sortOrder: z.number().int().optional(),
  isPublic: z.boolean().default(true),
});

const toNullableDate = (v: string | null | undefined) =>
  v && v.trim() ? v.trim() : null;

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ stages: [], dbReady: false });
  }

  try {
    const authed = await isAdminAuthenticated();
    const db = getDb();
    let rows = authed
      ? await db
          .select()
          .from(stages)
          .orderBy(asc(stages.sortOrder), asc(stages.id))
      : await db
          .select()
          .from(stages)
          .where(eq(stages.isPublic, true))
          .orderBy(asc(stages.sortOrder), asc(stages.id));

    if (rows.length === 0 && authed) {
      await ensureDefaultStages();
      rows = await db
        .select()
        .from(stages)
        .orderBy(asc(stages.sortOrder), asc(stages.id));
    }

    return NextResponse.json({ stages: rows, dbReady: true });
  } catch (error) {
    console.error("Stages GET error:", error);
    return NextResponse.json({ error: "读取排期列表失败" }, { status: 500 });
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
    const parsed = createStageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const db = getDb();
    const [created] = await db
      .insert(stages)
      .values({
        name: d.name,
        track: d.track,
        status: d.status,
        plannedStart: toNullableDate(d.plannedStart),
        plannedEnd: toNullableDate(d.plannedEnd),
        actualStart: toNullableDate(d.actualStart),
        actualEnd: toNullableDate(d.actualEnd),
        progress: d.progress,
        sortOrder:
          d.sortOrder ?? (d.track === "procurement" ? 150 : 90),
        isPublic: d.isPublic,
      })
      .returning();

    return NextResponse.json({ stage: created }, { status: 201 });
  } catch (error) {
    console.error("Stages POST error:", error);
    return NextResponse.json({ error: "创建工序失败" }, { status: 500 });
  }
}
