import Link from "next/link";
import { ArrowRight, Pin, Scale } from "lucide-react";
import {
  DEMO_DAILY_TASKS,
  DEMO_EXPENSES,
  DEMO_MEMOS,
  DEMO_STAGES,
  DEMO_TODAY,
  DEMO_WEIGHTS,
} from "@/lib/demo-data";

export const dynamic = "force-dynamic";

export default function StudioHomePage() {
  const todayTasks = DEMO_DAILY_TASKS.filter((t) => t.taskDate === DEMO_TODAY);
  const doneCount = todayTasks.filter((t) => t.status === "done").length;
  const pinnedMemos = DEMO_MEMOS.filter((m) => m.isPinned);
  const totalBudget = DEMO_EXPENSES.reduce((s, e) => s + e.budgetAmount, 0);
  const totalPaid = DEMO_EXPENSES.reduce((s, e) => s + e.paidAmount, 0);
  const activeStage = DEMO_STAGES.find((s) => s.status === "in_progress");
  const latestWeight = DEMO_WEIGHTS[0];

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between border-b border-hairline pb-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
            今日工作台
          </h1>
          <p className="mt-1 text-[13px] text-muted tabular-nums">
            {DEMO_TODAY} · 已完成 {doneCount}/{todayTasks.length} 项待办
          </p>
        </div>
        <Link
          href="/studio/weight"
          className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 text-[13px] font-medium text-ink tabular-nums transition-colors duration-150 hover:border-accent"
        >
          <Scale className="h-4 w-4 text-accent" />
          <span>{latestWeight.weightKg} kg</span>
        </Link>
      </div>

      {/* Compact numeric overview */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Link
          href="/studio/renovation"
          className="rounded-xl border border-hairline bg-surface p-4 transition-colors duration-150 hover:border-accent/60"
        >
          <p className="text-[13px] text-muted">当前主阶段</p>
          <p className="mt-1 truncate text-[15px] font-semibold text-ink">
            {activeStage?.name}
          </p>
          <p className="mt-1 text-[13px] text-accent tabular-nums">
            进度 {activeStage?.progress}%
          </p>
        </Link>

        <Link
          href="/studio/renovation"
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
            已完成 {doneCount} 项 · 待办 {todayTasks.length - doneCount} 项
          </p>
          <p className="mt-1 text-[13px] text-done">点击进入年度热力图</p>
        </Link>
      </div>

      {/* Pinned memos preview */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[18px] font-semibold text-ink">置顶备忘与知识</h2>
          <Link
            href="/studio/memos"
            className="inline-flex items-center gap-1 text-[13px] font-medium text-accent"
          >
            <span>全部备忘</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-4">
          {pinnedMemos.map((memo) => (
            <div key={memo.id} className="py-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[15px] font-medium text-ink">
                  <Pin className="h-3.5 w-3.5 text-accent" />
                  <span>{memo.title}</span>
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
      </section>
    </div>
  );
}
