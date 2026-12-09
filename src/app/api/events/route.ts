import { and, asc, eq, gte, lte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { dailyMeta, dailyTasks } from "@/db/schema";
import { isAdminAuthenticated, verifyBearerToken } from "@/lib/auth";

const createTaskSchema = z.object({
  taskDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  text: z.string().trim().min(1, "请输入任务内容").max(300),
  status: z.enum(["todo", "done", "giveup"]).default("todo"),
  stageId: z.number().int().positive().nullable().optional(),
  memoId: z.number().int().positive().nullable().optional(),
});

const updateTaskSchema = z.object({
  id: z.number().int().positive(),
  text: z.string().trim().min(1).max(300).optional(),
  status: z.enum(["todo", "done", "giveup"]).optional(),
  sortOrder: z.number().int().optional(),
});

async function isAuthorized(request: Request) {
  if (await isAdminAuthenticated()) return true;
  return verifyBearerToken(request.headers.get("authorization"));
}

export async function GET(request: Request) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ tasks: [], emojis: {}, dbReady: false });
  }

  const { searchParams } = new URL(request.url);
  const yearParam = searchParams.get("year")?.trim();
  const validYear =
    yearParam && /^\d{4}$/.test(yearParam) ? yearParam : null;
  const startDate = validYear ? `${validYear}-01-01` : null;
  const endDate = validYear ? `${validYear}-12-31` : null;

  try {
    const db = getDb();
    const [tasks, metas] = await Promise.all([
      startDate && endDate
        ? db
            .select()
            .from(dailyTasks)
            .where(
              and(
                gte(dailyTasks.taskDate, startDate),
                lte(dailyTasks.taskDate, endDate),
              ),
            )
            .orderBy(
              asc(dailyTasks.taskDate),
              asc(dailyTasks.sortOrder),
              asc(dailyTasks.id),
            )
        : db
            .select()
            .from(dailyTasks)
            .orderBy(
              asc(dailyTasks.taskDate),
              asc(dailyTasks.sortOrder),
              asc(dailyTasks.id),
            ),
      startDate && endDate
        ? db
            .select()
            .from(dailyMeta)
            .where(
              and(
                gte(dailyMeta.taskDate, startDate),
                lte(dailyMeta.taskDate, endDate),
              ),
            )
        : db.select().from(dailyMeta),
    ]);

    const emojis: Record<string, string> = {};
    for (const m of metas) {
      if (m.emoji) emojis[m.taskDate] = m.emoji;
    }

    return NextResponse.json({ tasks, emojis, dbReady: true });
  } catch (error) {
    console.error("Events GET error:", error);
    return NextResponse.json({ error: "读取日程任务失败" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const db = getDb();
    const [created] = await db
      .insert(dailyTasks)
      .values({
        taskDate: parsed.data.taskDate,
        text: parsed.data.text,
        status: parsed.data.status,
        stageId: parsed.data.stageId ?? null,
        memoId: parsed.data.memoId ?? null,
      })
      .returning();

    return NextResponse.json({ task: created }, { status: 201 });
  } catch (error) {
    console.error("Events POST error:", error);
    return NextResponse.json({ error: "新增任务失败" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const parsed = updateTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.text !== undefined) updates.text = parsed.data.text;
    if (parsed.data.status !== undefined) updates.status = parsed.data.status;
    if (parsed.data.sortOrder !== undefined) updates.sortOrder = parsed.data.sortOrder;

    const db = getDb();
    const [updated] = await db
      .update(dailyTasks)
      .set(updates)
      .where(eq(dailyTasks.id, parsed.data.id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    }

    return NextResponse.json({ task: updated });
  } catch (error) {
    console.error("Events PATCH error:", error);
    return NextResponse.json({ error: "更新任务失败" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await isAuthorized(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "无效的任务 ID" }, { status: 400 });
  }

  try {
    const db = getDb();
    await db.delete(dailyTasks).where(eq(dailyTasks.id, id));
    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error("Events DELETE error:", error);
    return NextResponse.json({ error: "删除任务失败" }, { status: 500 });
  }
}
