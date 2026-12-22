"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Solar } from "lunar-javascript";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pencil,
  Plus,
  StickyNote,
  X,
} from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { CN_HOLIDAYS, CN_MAKEUP_WORKDAYS } from "@/lib/holidays";
import { readLocalCache, writeLocalCache } from "@/lib/local-cache";

export type HeatmapTaskItem = {
  id: number;
  taskDate: string;
  text: string;
  status: "todo" | "done" | "giveup" | string;
  stageName?: string | null;
  memoId?: number | null;
};

export type HeatmapMemoItem = {
  id: number;
  title?: string | null;
  content: string;
  tags: string[];
  memoDate: string | null;
};

const WEEKDAY_MAP = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const MIN_YEAR = 2026;

const QUICK_EMOJIS = [
  "🏠",
  "🔨",
  "⚡",
  "🪟",
  "🧱",
  "🎨",
  "🔧",
  "🎉",
  "🏃",
  "📚",
  "✈️",
  "❤️",
];

type DayCellMeta = {
  date: string;
  weekday: string;
  holiday?: string;
  isMakeup: boolean;
  isWeekend: boolean;
  isToday: boolean;
};

type YearCachePayload = {
  tasks: HeatmapTaskItem[];
  emojis: Record<string, string>;
  memos?: HeatmapMemoItem[];
};

function getLocalTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildDecadeRows(year: number, today: string): DayCellMeta[][] {
  const days: DayCellMeta[] = [];
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31));

  for (let ts = start.getTime(); ts <= end.getTime(); ts += 86400000) {
    const d = new Date(ts);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    const dateStr = `${y}-${m}-${day}`;
    const dow = d.getUTCDay();
    const isMakeup = CN_MAKEUP_WORKDAYS.has(dateStr);
    const isWeekend = (dow === 0 || dow === 6) && !isMakeup;

    days.push({
      date: dateStr,
      weekday: WEEKDAY_MAP[dow],
      holiday: CN_HOLIDAYS[dateStr],
      isMakeup,
      isWeekend,
      isToday: dateStr === today,
    });
  }

  const rows: DayCellMeta[][] = [];
  for (let i = 0; i < days.length; i += 10) {
    rows.push(days.slice(i, i + 10));
  }
  return rows;
}

function getLunarStr(dateStr: string): string {
  try {
    const [y, m, d] = dateStr.split("-").map(Number);
    const lunar = Solar.fromYmd(y, m, d).getLunar();
    const jieqi = lunar.getJieQi();
    return `${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}${jieqi ? ` ${jieqi}` : ""}`;
  } catch {
    return "";
  }
}

function getLevelBgClass(level: number): string {
  switch (level) {
    case 1:
      return "bg-[#9be9a8] dark:bg-[#0e4429]";
    case 2:
      return "bg-[#40c463] dark:bg-[#006d32]";
    case 3:
      return "bg-[#30a14e] dark:bg-[#26a641]";
    case 4:
      return "bg-[#216e39] dark:bg-[#39d353]";
    default:
      return "bg-subtle";
  }
}

export function StudioHeatmap({
  initialTasks = [],
  initialMemos = [],
  initialEmojis = {},
  dbConnected = true,
}: {
  initialTasks?: HeatmapTaskItem[];
  initialMemos?: HeatmapMemoItem[];
  initialEmojis?: Record<string, string>;
  dbConnected?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const action = searchParams.get("action");

  const [todayStr, setTodayStr] = useState<string>("2026-12-07");
  const currentYear = Number(todayStr.slice(0, 4)) || 2026;
  const maxYear = currentYear + 1;

  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const displayYear = selectedYear ?? currentYear;
  const isCurrentYear = displayYear === currentYear;

  const [tasks, setTasks] = useState<HeatmapTaskItem[]>(initialTasks);
  const [todayTasks, setTodayTasks] = useState<HeatmapTaskItem[]>(initialTasks);
  const [memos, setMemos] = useState<HeatmapMemoItem[]>(initialMemos);
  const [emojis, setEmojis] = useState<Record<string, string>>(initialEmojis);
  const [todayHydrated, setTodayHydrated] = useState(initialTasks.length > 0);
  const [expanded, setExpanded] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [newTaskText, setNewTaskText] = useState("");
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [editingText, setEditingText] = useState("");
  const taskInputRef = useRef<HTMLInputElement | null>(null);
  const editInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setTodayStr(getLocalTodayYmd());
  }, []);

  useEffect(() => {
    if (action === "today") {
      const today = getLocalTodayYmd();
      setTodayStr(today);
      setSelectedYear(null);
      setSelectedDate(today);
      router.replace("/studio/year", { scroll: false });
      window.setTimeout(() => taskInputRef.current?.focus(), 260);
    }
  }, [action, router]);

  // 按年份读取本地 SWR 缓存
  useEffect(() => {
    const yearKey = `heatmap:${displayYear}`;
    const cached =
      readLocalCache<YearCachePayload>(yearKey) ??
      (isCurrentYear ? readLocalCache<YearCachePayload>("heatmap") : null);

    if (cached) {
      const nextTasks = Array.isArray(cached.tasks) ? cached.tasks : [];
      const nextEmojis =
        cached.emojis && typeof cached.emojis === "object" ? cached.emojis : {};
      setTasks(nextTasks);
      setEmojis(nextEmojis);
      if (Array.isArray(cached.memos)) setMemos(cached.memos);
      if (isCurrentYear) {
        setTodayTasks(nextTasks.filter((t) => t.taskDate === todayStr));
        setTodayHydrated(true);
      }
    } else if (!isCurrentYear) {
      setTasks([]);
      setEmojis({});
    }
  }, [displayYear, isCurrentYear, todayStr]);

  // 写入按年分桶的本地缓存
  useEffect(() => {
    if (
      dbConnected &&
      (tasks.length > 0 || Object.keys(emojis).length > 0 || memos.length > 0)
    ) {
      writeLocalCache(`heatmap:${displayYear}`, { tasks, emojis, memos });
    }
  }, [dbConnected, displayYear, tasks, emojis, memos]);

  // 从服务端同步当前所选年份的数据
  useEffect(() => {
    if (!dbConnected) {
      setTodayHydrated(true);
      return;
    }
    let cancelled = false;

    const syncLatest = async () => {
      try {
        const [eventsRes, memosRes] = await Promise.all([
          fetch(`/api/events?year=${displayYear}`, { cache: "no-store" }),
          fetch("/api/memos", { cache: "no-store" }),
        ]);
        if (cancelled) return;

        if (eventsRes.ok) {
          const data = await eventsRes.json().catch(() => ({}));
          if (!cancelled && data.dbReady && Array.isArray(data.tasks)) {
            setTasks((prev) =>
              JSON.stringify(prev) === JSON.stringify(data.tasks)
                ? prev
                : data.tasks,
            );
            if (isCurrentYear) {
              const latestToday = data.tasks.filter(
                (t: HeatmapTaskItem) => t.taskDate === todayStr,
              );
              setTodayTasks((prev) =>
                JSON.stringify(prev) === JSON.stringify(latestToday)
                  ? prev
                  : latestToday,
              );
              setTodayHydrated(true);
            }
            if (data.emojis && typeof data.emojis === "object") {
              setEmojis((prev) =>
                JSON.stringify(prev) === JSON.stringify(data.emojis)
                  ? prev
                  : data.emojis,
              );
            }
            writeLocalCache(`heatmap:${displayYear}`, {
              tasks: data.tasks,
              emojis:
                data.emojis && typeof data.emojis === "object"
                  ? data.emojis
                  : {},
            });
          }
        }
        if (memosRes.ok) {
          const mData = await memosRes.json().catch(() => ({}));
          if (!cancelled && mData.dbReady && Array.isArray(mData.memos)) {
            const datedMemos: HeatmapMemoItem[] = mData.memos
              .filter((m: HeatmapMemoItem) => Boolean(m.memoDate))
              .map((m: HeatmapMemoItem) => ({
                id: m.id,
                title: m.title,
                content: m.content,
                tags: m.tags ?? [],
                memoDate: m.memoDate,
              }));
            setMemos((prev) =>
              JSON.stringify(prev) === JSON.stringify(datedMemos)
                ? prev
                : datedMemos,
            );
          }
        }
      } catch {
        // Ignore offline errors
      } finally {
        if (!cancelled && isCurrentYear) {
          setTodayHydrated(true);
        }
      }
    };

    syncLatest();
    const onVisible = () => {
      if (document.visibilityState === "visible") syncLatest();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [dbConnected, displayYear, isCurrentYear, todayStr]);

  const allRows = useMemo(
    () => buildDecadeRows(displayYear, todayStr),
    [displayYear, todayStr],
  );

  const todayRowIndex = useMemo(() => {
    const idx = allRows.findIndex((row) => row.some((c) => c.isToday));
    return idx === -1 ? allRows.length - 1 : idx;
  }, [allRows]);

  // 当前年折叠时显示 5 行（前2+今日+后2）；切到非当前年默认展开全年
  const visibleRows = useMemo(() => {
    if (!isCurrentYear || expanded) {
      return allRows.map((row, idx) => ({ row, rowNumber: idx + 1 }));
    }
    let startIdx = Math.max(0, todayRowIndex - 2);
    let endIdx = Math.min(allRows.length, startIdx + 5);
    if (endIdx - startIdx < 5) {
      startIdx = Math.max(0, endIdx - 5);
    }
    return allRows.slice(startIdx, endIdx).map((row, offset) => ({
      row,
      rowNumber: startIdx + offset + 1,
    }));
  }, [allRows, expanded, isCurrentYear, todayRowIndex]);

  const statByDate = useMemo(() => {
    const map = new Map<
      string,
      { done: number; todo: number; memos: number }
    >();
    for (const t of tasks) {
      const cur = map.get(t.taskDate) ?? { done: 0, todo: 0, memos: 0 };
      if (t.status === "done") cur.done += 1;
      if (t.status === "todo") cur.todo += 1;
      map.set(t.taskDate, cur);
    }
    for (const m of memos) {
      if (!m.memoDate) continue;
      const cur = map.get(m.memoDate) ?? { done: 0, todo: 0, memos: 0 };
      cur.memos += 1;
      map.set(m.memoDate, cur);
    }
    return map;
  }, [tasks, memos]);

  const selectedMeta = useMemo(() => {
    if (!selectedDate) return null;
    for (const row of allRows) {
      const found = row.find((c) => c.date === selectedDate);
      if (found) return found;
    }
    return null;
  }, [allRows, selectedDate]);

  const dayTasks = useMemo(
    () => (selectedDate ? tasks.filter((t) => t.taskDate === selectedDate) : []),
    [tasks, selectedDate],
  );

  const dayMemos = useMemo(
    () =>
      selectedDate
        ? memos.filter((m) => m.memoDate === selectedDate)
        : [],
    [memos, selectedDate],
  );

  const switchYear = (targetYear: number) => {
    const clamped = Math.max(MIN_YEAR, Math.min(maxYear, targetYear));
    setSelectedDate(null);
    if (clamped === currentYear) {
      setSelectedYear(null);
      setExpanded(false);
    } else {
      setSelectedYear(clamped);
    }
  };

  const openToday = () => {
    setSelectedYear(null);
    setSelectedDate(todayStr);
  };

  const toggleStatus = async (task: HeatmapTaskItem) => {
    const nextStatus =
      task.status === "giveup"
        ? "todo"
        : task.status === "done"
          ? "todo"
          : "done";

    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)),
    );
    if (task.taskDate === todayStr) {
      setTodayTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)),
      );
    }

    if (dbConnected) {
      await fetch("/api/events", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: task.id, status: nextStatus }),
      }).catch(() => {});
    }
  };

  const giveUpOrDelete = async (task: HeatmapTaskItem) => {
    if (task.status === "giveup") {
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      if (task.taskDate === todayStr) {
        setTodayTasks((prev) => prev.filter((t) => t.id !== task.id));
      }
      if (dbConnected) {
        await fetch(`/api/events?id=${task.id}`, { method: "DELETE" }).catch(
          () => {},
        );
      }
      return;
    }

    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: "giveup" } : t)),
    );
    if (task.taskDate === todayStr) {
      setTodayTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, status: "giveup" } : t)),
      );
    }
    if (dbConnected) {
      await fetch("/api/events", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: task.id, status: "giveup" }),
      }).catch(() => {});
    }
  };

  const startEditTask = (task: HeatmapTaskItem) => {
    setEditingTaskId(task.id);
    setEditingText(task.text);
    window.setTimeout(() => editInputRef.current?.focus(), 20);
  };

  const cancelEditTask = () => {
    setEditingTaskId(null);
    setEditingText("");
  };

  const saveEditTask = async (task: HeatmapTaskItem) => {
    const trimmed = editingText.trim();
    setEditingTaskId(null);
    setEditingText("");
    if (!trimmed || trimmed === task.text) return;

    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, text: trimmed } : t)),
    );
    if (task.taskDate === todayStr) {
      setTodayTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, text: trimmed } : t)),
      );
    }

    if (dbConnected) {
      await fetch("/api/events", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: task.id, text: trimmed }),
      }).catch(() => {});
    }
  };

  const addTask = async (
    status: "todo" | "done",
    customText?: string,
    memoId?: number,
  ) => {
    const trimmed = (customText ?? newTaskText).trim();
    if (!trimmed || !selectedDate) return;

    if (!customText) setNewTaskText("");

    if (dbConnected) {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskDate: selectedDate,
          text: trimmed,
          status,
          memoId: memoId ?? null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.task) {
        setTasks((prev) => [...prev, data.task]);
        if (selectedDate === todayStr) {
          setTodayTasks((prev) => [...prev, data.task]);
        }
        return;
      }
    }

    const fallbackTask: HeatmapTaskItem = {
      id: Date.now(),
      taskDate: selectedDate,
      text: trimmed,
      status,
      memoId: memoId ?? null,
    };
    setTasks((prev) => [...prev, fallbackTask]);
    if (selectedDate === todayStr) {
      setTodayTasks((prev) => [...prev, fallbackTask]);
    }
  };

  const setDayEmoji = async (date: string, emoji: string) => {
    const cleaned = emoji.trim();
    setEmojis((prev) => {
      const next = { ...prev };
      if (!cleaned) delete next[date];
      else next[date] = cleaned;
      return next;
    });

    if (dbConnected) {
      await fetch("/api/events/emoji", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskDate: date, emoji: cleaned }),
      }).catch(() => {});
    }
  };

  const todayVisibleTasks = todayTasks.filter(
    (t) => t.taskDate === todayStr && t.status !== "giveup",
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] text-muted">一年只是 36 个 10 天而已</p>
        <div className="flex shrink-0 items-center gap-2">
          {isCurrentYear && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-hairline bg-surface px-3 text-[13px] font-medium text-ink transition-colors duration-150 hover:border-accent"
            >
              {expanded ? (
                <>
                  <ChevronUp className="h-4 w-4" />
                  <span>收起</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4" />
                  <span>展开全年</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={openToday}
            className="h-9 rounded-lg bg-accent px-3 text-[13px] font-medium text-white"
          >
            今日
          </button>
        </div>
      </div>

      {/* Vertical 10-per-row Decade Heatmap Card */}
      <div className="rounded-xl border border-hairline bg-surface p-3.5 md:p-5">
        <div className="mx-auto max-w-[420px]">
          <div className="mb-3 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => switchYear(displayYear - 1)}
              disabled={displayYear <= MIN_YEAR}
              aria-label="上一年"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-hairline bg-canvas text-ink transition-colors duration-150 hover:border-accent disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[4.5rem] text-center text-[15px] font-semibold text-ink tabular-nums">
              {displayYear}
            </span>
            <button
              type="button"
              onClick={() => switchYear(displayYear + 1)}
              disabled={displayYear >= maxYear}
              aria-label="下一年"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-hairline bg-canvas text-ink transition-colors duration-150 hover:border-accent disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-2 grid grid-cols-[28px_repeat(10,minmax(0,1fr))] items-center gap-1.5 text-center text-[12px] text-muted tabular-nums">
            <span />
            {Array.from({ length: 10 }, (_, i) => (
              <span key={i + 1}>{i + 1}</span>
            ))}
          </div>

          <div className="space-y-1.5">
            {visibleRows.map(({ row, rowNumber }) => (
              <div
                key={rowNumber}
                className="grid grid-cols-[28px_repeat(10,minmax(0,1fr))] items-center gap-1.5"
              >
                <span className="pr-1 text-right text-[12px] text-muted tabular-nums">
                  #{rowNumber}
                </span>
                {row.map((cell) => {
                  const stat = statByDate.get(cell.date);
                  const doneCount = stat?.done ?? 0;
                  const hasTodo = (stat?.todo ?? 0) > 0;
                  const emoji = emojis[cell.date];

                  let level = 0;
                  if (doneCount >= 7) level = 4;
                  else if (doneCount >= 5) level = 3;
                  else if (doneCount >= 2) level = 2;
                  else if (doneCount >= 1) level = 1;

                  const borderStyle = cell.isToday
                    ? undefined
                    : cell.holiday
                      ? { boxShadow: "inset 0 0 0 1.5px rgba(217, 119, 6, 0.8)" }
                      : cell.isWeekend
                        ? { boxShadow: "inset 0 0 0 1.5px rgba(8, 145, 178, 0.65)" }
                        : undefined;

                  return (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => setSelectedDate(cell.date)}
                      style={borderStyle}
                      title={`${cell.date} ${cell.weekday}${cell.holiday ? ` · ${cell.holiday}` : ""}${cell.isMakeup ? " (班)" : ""}`}
                      className={`relative flex aspect-square w-full items-center justify-center rounded-[6px] text-[14px] leading-none transition-transform duration-150 active:scale-90 ${getLevelBgClass(level)} ${
                        cell.isToday ? "heatmap-today-pulse z-10" : ""
                      }`}
                    >
                      {emoji && (
                        <span className="pointer-events-none select-none drop-shadow-xs">
                          {emoji}
                        </span>
                      )}
                      {hasTodo && (
                        <span
                          aria-label="有未完成待办"
                          className="pointer-events-none absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#ef4444] ring-1 ring-surface"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-hairline pt-3 text-[12px] text-muted">
          <span className="inline-flex items-center gap-1">
            <span>Less</span>
            <span className="h-3 w-3 rounded-[3px] bg-subtle" />
            <span className="h-3 w-3 rounded-[3px] bg-[#9be9a8] dark:bg-[#0e4429]" />
            <span className="h-3 w-3 rounded-[3px] bg-[#40c463] dark:bg-[#006d32]" />
            <span className="h-3 w-3 rounded-[3px] bg-[#30a14e] dark:bg-[#26a641]" />
            <span className="h-3 w-3 rounded-[3px] bg-[#216e39] dark:bg-[#39d353]" />
            <span>More</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="h-3 w-3 rounded-[3px] bg-subtle"
              style={{ boxShadow: "inset 0 0 0 1.5px rgba(217, 119, 6, 0.85)" }}
            />
            节假日
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="h-3 w-3 rounded-[3px] bg-subtle"
              style={{ boxShadow: "inset 0 0 0 1.5px rgba(8, 145, 178, 0.7)" }}
            />
            周末
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#ef4444]" />
            有待办
          </span>
        </div>
      </div>

      {/* Today quick task list */}
      <div className="rounded-xl border border-hairline bg-surface p-4">
        <div className="flex items-baseline justify-between border-b border-hairline pb-2.5">
          <h2 className="text-[16px] font-semibold text-ink tabular-nums">
            今日待办与完成（{todayStr}）
          </h2>
          <button
            type="button"
            onClick={openToday}
            className="text-[13px] font-medium text-accent"
          >
            打开面板
          </button>
        </div>
        {!todayHydrated ? (
          <div className="mt-2 space-y-2.5 py-2">
            <div className="h-4 w-2/3 animate-pulse rounded bg-subtle" />
            <div className="h-4 w-1/2 animate-pulse rounded bg-subtle" />
          </div>
        ) : todayVisibleTasks.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted">今日无事</p>
        ) : (
          <ul className="mt-2 divide-y divide-hairline">
            {todayVisibleTasks.map((t) => (
              <li key={t.id} className="flex items-center gap-2.5 py-2.5">
                {editingTaskId === t.id && !selectedDate ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      saveEditTask(t);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-1.5"
                  >
                    <input
                      ref={editInputRef}
                      type="text"
                      autoComplete="off"
                      data-form-type="other"
                      maxLength={300}
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") cancelEditTask();
                      }}
                      className="h-9 min-w-0 flex-1 rounded-lg border border-accent bg-canvas px-2.5 text-[15px] text-ink outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="保存修改"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent text-white"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelEditTask}
                      aria-label="取消编辑"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => toggleStatus(t)}
                      aria-label="切换完成状态"
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors duration-150 ${
                        t.status === "done"
                          ? "border-done bg-done text-white"
                          : "border-hairline bg-canvas"
                      }`}
                    >
                      {t.status === "done" && <Check className="h-3.5 w-3.5" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[15px] ${
                          t.status === "done"
                            ? "text-muted line-through"
                            : "text-ink"
                        }`}
                      >
                        {t.text}
                      </p>
                      {t.stageName && (
                        <p className="text-[13px] text-muted">{t.stageName}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => startEditTask(t)}
                      aria-label="编辑待办"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Day Task + Emoji Picker + Linked Memo Bottom Sheet */}
      <BottomSheet
        open={Boolean(selectedDate)}
        onClose={() => {
          setSelectedDate(null);
          cancelEditTask();
        }}
        title={
          selectedMeta ? `${selectedMeta.date} ${selectedMeta.weekday}` : ""
        }
      >
        {selectedDate && selectedMeta && (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-subtle/60 p-3">
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  autoComplete="off"
                  data-form-type="other"
                  maxLength={4}
                  value={emojis[selectedDate] ?? ""}
                  onChange={(e) => setDayEmoji(selectedDate, e.target.value)}
                  placeholder="🫥"
                  aria-label="当日热力图 Emoji 图标"
                  className="h-11 w-11 rounded-lg border border-dashed border-hairline bg-surface text-center text-[20px] outline-none focus:border-solid focus:border-accent"
                />
                <div className="text-[13px]">
                  <p className="font-medium text-ink">
                    {getLunarStr(selectedDate)}
                    {selectedMeta.holiday && (
                      <span className="ml-2 text-warn">
                        {selectedMeta.holiday}
                      </span>
                    )}
                    {selectedMeta.isMakeup && (
                      <span className="ml-2 text-[#ef4444]">班</span>
                    )}
                  </p>
                </div>
              </div>
              {emojis[selectedDate] && (
                <button
                  type="button"
                  onClick={() => setDayEmoji(selectedDate, "")}
                  className="text-[13px] text-muted hover:text-ink"
                >
                  清除
                </button>
              )}
            </div>

            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {QUICK_EMOJIS.map((em) => {
                const active = emojis[selectedDate] === em;
                return (
                  <button
                    key={em}
                    type="button"
                    onClick={() =>
                      setDayEmoji(selectedDate, active ? "" : em)
                    }
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-[18px] transition-colors duration-150 ${
                      active
                        ? "border-accent bg-accent-soft"
                        : "border-hairline bg-surface hover:bg-subtle"
                    }`}
                  >
                    {em}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                addTask("todo");
              }}
              autoComplete="off"
              className="flex items-center gap-2"
            >
              <input
                ref={taskInputRef}
                type="text"
                autoComplete="off"
                data-form-type="other"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                placeholder="做点什么呢..."
                className="h-11 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={() => addTask("done")}
                title="直接记为已完成"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-hairline bg-surface text-done hover:border-done"
              >
                <Check className="h-5 w-5" />
              </button>
              <button
                type="submit"
                title="加入待办"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent text-white"
              >
                <Plus className="h-5 w-5" />
              </button>
            </form>

            {dayTasks.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-muted">
                今日无事
              </p>
            ) : (
              (["todo", "done", "giveup"] as const).map((statusKey) => {
                const group = dayTasks.filter((t) => t.status === statusKey);
                if (group.length === 0) return null;
                const label =
                  statusKey === "todo"
                    ? "TODO"
                    : statusKey === "done"
                      ? "DONE"
                      : "GIVE UP";
                return (
                  <div key={statusKey} className="space-y-1.5">
                    <h3 className="text-[13px] font-semibold text-muted tabular-nums">
                      {label}（{group.length}）
                    </h3>
                    <ul className="divide-y divide-hairline rounded-lg border border-hairline bg-canvas px-3">
                      {group.map((t) => (
                        <li
                          key={t.id}
                          className="flex items-center justify-between gap-2 py-2.5"
                        >
                          {editingTaskId === t.id ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                saveEditTask(t);
                              }}
                              className="flex min-w-0 flex-1 items-center gap-1.5"
                            >
                              <input
                                ref={editInputRef}
                                type="text"
                                autoComplete="off"
                                data-form-type="other"
                                maxLength={300}
                                value={editingText}
                                onChange={(e) => setEditingText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Escape") cancelEditTask();
                                }}
                                className="h-9 min-w-0 flex-1 rounded-lg border border-accent bg-surface px-2.5 text-[15px] text-ink outline-none"
                              />
                              <button
                                type="submit"
                                aria-label="保存修改"
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent text-white"
                              >
                                <Check className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={cancelEditTask}
                                aria-label="取消编辑"
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </form>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => toggleStatus(t)}
                                className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                              >
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                                    t.status === "done"
                                      ? "border-done bg-done text-white"
                                      : "border-hairline bg-surface"
                                  }`}
                                >
                                  {t.status === "done" && (
                                    <Check className="h-3.5 w-3.5" />
                                  )}
                                </span>
                                <span
                                  className={`break-words text-[15px] ${
                                    t.status === "done" || t.status === "giveup"
                                      ? "text-muted line-through"
                                      : "text-ink"
                                  }`}
                                >
                                  {t.text}
                                </span>
                              </button>
                              <div className="flex shrink-0 items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => startEditTask(t)}
                                  aria-label="编辑待办"
                                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => giveUpOrDelete(t)}
                                  title={
                                    t.status === "giveup"
                                      ? "彻底删除"
                                      : "放弃此项"
                                  }
                                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-[#ef4444]"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })
            )}

            {dayMemos.length > 0 && (
              <div className="space-y-2 border-t border-hairline pt-4">
                <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-accent">
                  <StickyNote className="h-4 w-4" />
                  <span>MEMO 关联备忘（{dayMemos.length}）</span>
                </h3>
                <div className="space-y-2.5">
                  {dayMemos.map((memo) => (
                    <div
                      key={memo.id}
                      className="rounded-lg border border-hairline bg-canvas p-3"
                    >
                      {memo.title && (
                        <p className="text-[15px] font-medium text-ink">
                          {memo.title}
                        </p>
                      )}
                      <p className="mt-1 whitespace-pre-line text-[13px] text-muted">
                        {memo.content}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between">
                        <span className="text-[12px] text-muted">
                          {memo.tags.map((t) => `#${t}`).join("  ")}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            addTask(
                              "todo",
                              memo.title || memo.content.slice(0, 28),
                              memo.id,
                            )
                          }
                          className="text-[13px] font-medium text-accent"
                        >
                          转为当日 TODO
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
