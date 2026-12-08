import { and, asc, desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import {
  dailyTasks,
  expenses,
  meals,
  memos,
  stages,
  weightRecords,
} from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

function getTodayCstYmd(): string {
  const nowCst = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return `${nowCst.getUTCFullYear()}-${String(nowCst.getUTCMonth() + 1).padStart(2, "0")}-${String(nowCst.getUTCDate()).padStart(2, "0")}`;
}

export async function GET() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const today = getTodayCstYmd();

  if (!isDatabaseConfigured()) {
    return NextResponse.json({
      dbReady: false,
      today,
      todayTotal: 0,
      todayDone: 0,
      activeStageName: "暂无进行中工序",
      activeStageProgress: 0,
      totalBudget: 0,
      totalPaid: 0,
      latestWeightKg: null,
      todayMealsCount: 0,
      pinnedMemos: [],
    });
  }

  try {
    const db = getDb();
    const [
      dbTodayTasks,
      dbStages,
      dbExpenses,
      dbWeights,
      dbTodayMeals,
      dbPinnedMemos,
    ] = await Promise.all([
      db.select().from(dailyTasks).where(eq(dailyTasks.taskDate, today)),
      db.select().from(stages).orderBy(asc(stages.sortOrder), asc(stages.id)),
      db
        .select({
          totalBudget: sql<string>`coalesce(sum(${expenses.budgetAmount}), 0)`,
          totalPaid: sql<string>`coalesce(sum(${expenses.paidAmount}), 0)`,
        })
        .from(expenses),
      db
        .select()
        .from(weightRecords)
        .orderBy(desc(weightRecords.measuredAt))
        .limit(1),
      db.select().from(meals).where(eq(meals.mealDate, today)),
      db
        .select()
        .from(memos)
        .where(and(eq(memos.isPinned, true), eq(memos.isArchived, false)))
        .orderBy(desc(memos.updatedAt))
        .limit(5),
    ]);

    const activeTasks = dbTodayTasks.filter((t) => t.status !== "giveup");
    const todayTotal = activeTasks.length;
    const todayDone = activeTasks.filter((t) => t.status === "done").length;

    const activeStage =
      dbStages.find((s) => s.status === "in_progress") ?? dbStages[0];

    const totalBudget = Number(dbExpenses[0]?.totalBudget ?? 0);
    const totalPaid = Number(dbExpenses[0]?.totalPaid ?? 0);
    const latestWeightKg = dbWeights[0] ? Number(dbWeights[0].weightKg) : null;
    const todayMealsCount = dbTodayMeals.length;
    const pinnedMemos = dbPinnedMemos.map((m) => ({
      id: m.id,
      title: m.title,
      content: m.content,
      memoDate: m.memoDate,
    }));

    return NextResponse.json({
      dbReady: true,
      today,
      todayTotal,
      todayDone,
      activeStageName: activeStage?.name ?? "暂无进行中工序",
      activeStageProgress: activeStage?.progress ?? 0,
      totalBudget,
      totalPaid,
      latestWeightKg,
      todayMealsCount,
      pinnedMemos,
    });
  } catch (error) {
    console.error("Studio summary GET error:", error);
    return NextResponse.json({ error: "读取总览失败" }, { status: 500 });
  }
}
