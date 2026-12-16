"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Pin, Utensils } from "lucide-react";
import { useStudioUser } from "@/components/studio-user-context";
import { readLocalCache, writeLocalCache } from "@/lib/local-cache";

type SummaryData = {
  today: string;
  todayTotal: number;
  todayDone: number;
  activeStageName: string;
  activeStageProgress: number;
  totalBudget: number;
  totalPaid: number;
  latestWeightKg: number | null;
  todayMealsCount: number;
  pinnedMemos: {
    id: number;
    title: string | null;
    content: string;
    memoDate: string | null;
  }[];
};

function getLocalTodayYmd(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const EMPTY_SUMMARY: SummaryData = {
  today: "",
  todayTotal: 0,
  todayDone: 0,
  activeStageName: "加载中...",
  activeStageProgress: 0,
  totalBudget: 0,
  totalPaid: 0,
  latestWeightKg: null,
  todayMealsCount: 0,
  pinnedMemos: [],
};

export function StudioToday() {
  const { displayName } = useStudioUser();
  const [summary, setSummary] = useState<SummaryData>(EMPTY_SUMMARY);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const cached = readLocalCache<SummaryData>("studio_summary");
    if (cached) {
      setSummary(cached);
      setHydrated(true);
    } else {
      setSummary((prev) => ({ ...prev, today: getLocalTodayYmd() }));
    }

    const fetchLatest = async () => {
      try {
        const res = await fetch("/api/studio/summary", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (!data || !data.today) return;
        const next: SummaryData = {
          today: data.today,
          todayTotal: Number(data.todayTotal ?? 0),
          todayDone: Number(data.todayDone ?? 0),
          activeStageName: String(data.activeStageName ?? "暂无进行中工序"),
          activeStageProgress: Number(data.activeStageProgress ?? 0),
          totalBudget: Number(data.totalBudget ?? 0),
          totalPaid: Number(data.totalPaid ?? 0),
          latestWeightKg:
            data.latestWeightKg != null ? Number(data.latestWeightKg) : null,
          todayMealsCount: Number(data.todayMealsCount ?? 0),
          pinnedMemos: Array.isArray(data.pinnedMemos) ? data.pinnedMemos : [],
        };
        setSummary((prev) =>
          JSON.stringify(prev) === JSON.stringify(next) ? prev : next,
        );
        writeLocalCache("studio_summary", next);
      } catch {
        // Ignore offline errors
      } finally {
        setHydrated(true);
      }
    };

    fetchLatest();

    const onVisible = () => {
      if (document.visibilityState === "visible") fetchLatest();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 border-b border-hairline pb-3">
        <div className="min-w-0">
          <h1 className="truncate text-[22px] font-semibold tracking-[-0.025em] text-ink">
            你好，{displayName}
          </h1>
          <p className="mt-1 text-[13px] text-muted tabular-nums">
            {summary.today || getLocalTodayYmd()} · 任务 {summary.todayDone}/
            {summary.todayTotal} · 食记 {summary.todayMealsCount} 顿
          </p>
        </div>
        <Link
          href="/studio/weight"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-hairline bg-surface px-3 text-[13px] font-medium text-ink tabular-nums transition-colors duration-150 hover:border-accent"
        >
          <Utensils className="h-4 w-4 shrink-0 text-accent" />
          <span>
            {summary.latestWeightKg != null
              ? `${summary.latestWeightKg.toFixed(1)} kg`
              : "食记与体重"}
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
            {summary.activeStageName}
          </p>
          <p className="mt-1 text-[13px] text-accent tabular-nums">
            进度 {summary.activeStageProgress}%
          </p>
        </Link>

        <Link
          href="/studio/renovation?tab=budget"
          className="rounded-xl border border-hairline bg-surface p-4 transition-colors duration-150 hover:border-accent/60"
        >
          <p className="text-[13px] text-muted">装修已付 / 预算</p>
          <p className="mt-1 text-[15px] font-semibold text-ink tabular-nums">
            ¥{summary.totalPaid.toLocaleString()}
          </p>
          <p className="mt-1 text-[13px] text-muted tabular-nums">
            预算 ¥{summary.totalBudget.toLocaleString()}
          </p>
        </Link>

        <Link
          href="/studio/year"
          className="col-span-2 rounded-xl border border-hairline bg-surface p-4 transition-colors duration-150 hover:border-accent/60 md:col-span-1"
        >
          <p className="text-[13px] text-muted">今日热力图进度</p>
          <p className="mt-1 text-[15px] font-semibold text-ink tabular-nums">
            已完成 {summary.todayDone} 项 · 待办{" "}
            {Math.max(summary.todayTotal - summary.todayDone, 0)} 项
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

        {!hydrated ? (
          <div className="h-24 animate-pulse rounded-xl border border-hairline bg-surface" />
        ) : summary.pinnedMemos.length === 0 ? (
          <div className="rounded-xl border border-hairline bg-surface p-6 text-center text-[13px] text-muted">
            暂无置顶备忘
          </div>
        ) : (
          <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-4">
            {summary.pinnedMemos.map((memo) => (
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
