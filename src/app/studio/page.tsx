import Link from "next/link";
import { and, asc, desc, eq } from "drizzle-orm";
import { ArrowRight, Pin, Utensils } from "lucide-react";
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

export const dynamic = "force-dynamic";

function getTodayCstYmd(): string {
  const nowCst = new Date(Date.now() + 8 * 60 * 60 * 1000);
  return `${nowCst.getUTCFullYear()}-${String(nowCst.getUTCMonth() + 1).padStart(2, "0")}-${String(nowCst.getUTCDate()).padStart(2, "0")}`;
}

export default async function StudioHomePage() {
  const sessionUser = await getSessionUser();
  const today = getTodayCstYmd();

  let todayTotal = 0;
  let todayDone = 0;
  let activeStageName = "暂无进行中工序";
  let activeStageProgress = 0;
  let totalBudget = 0;
  let totalPaid = 0;
  let latestWeightKg: number | null = null;
  let todayMealsCount = 0;
  let pinnedMemos: { id: number; title: string | null; content: string; memoDate: string | null }[] = [];

  if (isDatabaseConfigured()) {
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
        db.select().from(expenses),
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
      todayTotal = activeTasks.length;
      todayDone = activeTasks.filter((t) => t.status === "done").length;

      const activeStage =
        dbStages.find((s) => s.status === "in_progress") ?? dbStages[0];
      if (activeStage) {
        activeStageName = activeStage.name;
        activeStageProgress = activeStage.progress;
      }

      totalBudget = dbExpenses.reduce((s, e) => s + Number(e.budgetAmount), 0);
      totalPaid = dbExpenses.reduce((s, e) => s + Number(e.paidAmount), 0);
      latestWeightKg = dbWeights[0] ? Number(dbWeights[0].weightKg) : null;
      todayMealsCount = dbTodayMeals.length;
      pinnedMemos = dbPinnedMemos.map((m) => ({
        id: m.id,
        title: m.title,
        content: m.content,
        memoDate: m.memoDate,
      }));
    } catch {
      // Graceful fallback
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 border-b border-hairline pb-3">
        <div className="min-w-0">
          <h1 className="truncate text-[22px] font-semibold tracking-[-0.025em] text-ink">
            {sessionUser ? `你好，${sessionUser.displayName}` : "今日工作台"}
          </h1>
          <p className="mt-1 text-[13px] text-muted tabular-nums">
            {today} · 任务 {todayDone}/{todayTotal} · 三餐 {todayMealsCount} 顿
          </p>
        </div>
        <Link
          href="/studio/weight"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-hairline bg-surface px-3 text-[13px] font-medium text-ink tabular-nums transition-colors duration-150 hover:border-accent"
        >
          <Utensils className="h-4 w-4 shrink-0 text-accent" />
          <span>
            {latestWeightKg != null ? `${latestWeightKg.toFixed(1)} kg` : "饮食与体重"}
          </span>
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Link
          href="/studio/renovation?tab=gantt"
          className="rounded-xl border border-hairline bg-surface p-4 transition-colors duration-150 hover:border-accent/60"
        >
          <p className="text-[13px] text-muted">当前主阶段</p>
          <p className="mt-1 truncate text-[15px] font-semibold text-ink">
            {activeStageName}
          </p>
          <p className="mt-1 text-[13px] text-accent tabular-nums">
            进度 {activeStageProgress}%
          </p>
        </Link>

        <Link
          href="/studio/renovation?tab=budget"
          className="rounded-xl border border-hairline bg-surface p-4 transition-colors duration-150 hover:border-accent/60"
        >
          <p className="text-[13px] text-muted">装修已付 / 预算</p>
          <p className="mt-1 text-[15px] font-semibold text-ink tabular-nums">
            ¥{totalPaid.toLocaleString()}
          </p>
          <p className="mt-1 text-[13px] text-muted tabular-nums">
            预算 ¥{totalBudget.toLocaleString()}
          </p>
        </Link>

        <Link
          href="/studio/year"
          className="col-span-2 rounded-xl border border-hairline bg-surface p-4 transition-colors duration-150 hover:border-accent/60 md:col-span-1"
        >
          <p className="text-[13px] text-muted">今日热力图进度</p>
          <p className="mt-1 text-[15px] font-semibold text-ink tabular-nums">
            已完成 {todayDone} 项 · 待办 {Math.max(todayTotal - todayDone, 0)} 项
          </p>
          <p className="mt-1 text-[13px] text-done">年度热力图</p>
        </Link>
      </div>

      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[18px] font-semibold text-ink">置顶备忘</h2>
          <Link
            href="/studio/memos"
            className="inline-flex items-center gap-1 text-[13px] font-medium text-accent"
          >
            <span>全部</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {pinnedMemos.length === 0 ? (
          <div className="rounded-xl border border-hairline bg-surface p-5 text-[13px] text-muted">
            暂无置顶备忘
          </div>
        ) : (
          <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-4">
            {pinnedMemos.map((memo) => (
              <div key={memo.id} className="py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[15px] font-medium text-ink">
                    <Pin className="h-3.5 w-3.5 text-accent" />
                    <span>{memo.title || memo.content.slice(0, 20)}</span>
                  </p>
                  {memo.memoDate && (
                    <span className="text-[13px] text-accent tabular-nums">
                      {memo.memoDate}
                    </span>
                  )}
                </div>
                <p className="mt-1 line-clamp-2 text-[13px] text-muted">
                  {memo.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
