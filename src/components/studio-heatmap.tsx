"use client";

import { useEffect, useMemo, useState } from "react";
import { Solar } from "lunar-javascript";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Plus,
  StickyNote,
  X,
} from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import {
  DEMO_DAILY_TASKS,
  DEMO_DAY_EMOJIS,
  DEMO_MEMOS,
  DEMO_TODAY,
  type DemoMemo,
  type DemoTask,
} from "@/lib/demo-data";

const WEEKDAY_MAP = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

// 2026 法定节假日（沿用原 year 项目配置）
const HOLIDAYS_2026: Record<string, string> = {
  "2026-01-01": "元旦",
  "2026-01-02": "元旦",
  "2026-01-03": "元旦",
  "2026-02-15": "春节",
  "2026-02-16": "春节",
  "2026-02-17": "春节",
  "2026-02-18": "春节",
  "2026-02-19": "春节",
  "2026-02-20": "春节",
  "2026-02-21": "春节",
  "2026-02-22": "春节",
  "2026-02-23": "春节",
  "2026-04-04": "清明节",
  "2026-04-05": "清明节",
  "2026-04-06": "清明节",
  "2026-05-01": "劳动节",
  "2026-05-02": "劳动节",
  "2026-05-03": "劳动节",
  "2026-05-04": "劳动节",
  "2026-05-05": "劳动节",
  "2026-06-19": "端午节",
  "2026-06-20": "端午节",
  "2026-06-21": "端午节",
  "2026-09-25": "中秋节",
  "2026-09-26": "中秋节",
  "2026-09-27": "中秋节",
  "2026-10-01": "国庆节",
  "2026-10-02": "国庆节",
  "2026-10-03": "国庆节",
  "2026-10-04": "国庆节",
  "2026-10-05": "国庆节",
  "2026-10-06": "国庆节",
  "2026-10-07": "国庆节",
};

const MAKEUP_WORKDAYS_2026 = new Set([
  "2026-01-04",
  "2026-02-14",
  "2026-02-28",
  "2026-05-09",
  "2026-09-20",
  "2026-10-10",
]);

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
    const isMakeup = MAKEUP_WORKDAYS_2026.has(dateStr);
    const isWeekend = (dow === 0 || dow === 6) && !isMakeup;

    days.push({
      date: dateStr,
      weekday: WEEKDAY_MAP[dow],
      holiday: HOLIDAYS_2026[dateStr],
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

function getLocalTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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
  initialTasks = DEMO_DAILY_TASKS,
  initialMemos = DEMO_MEMOS,
  initialEmojis = DEMO_DAY_EMOJIS,
}: {
  initialTasks?: DemoTask[];
  initialMemos?: DemoMemo[];
  initialEmojis?: Record<string, string>;
}) {
  const [todayStr, setTodayStr] = useState<string>(DEMO_TODAY);
  const [tasks, setTasks] = useState<DemoTask[]>(initialTasks);
  const [emojis, setEmojis] = useState<Record<string, string>>(initialEmojis);
  const [expanded, setExpanded] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [newTaskText, setNewTaskText] = useState("");

  // 使用浏览器本地当前日期，避免时区偏移导致高亮到昨天
  useEffect(() => {
    setTodayStr(getLocalTodayYmd());
  }, []);

  const displayYear = Number(todayStr.slice(0, 4)) || 2026;
  const allRows = useMemo(
    () => buildDecadeRows(displayYear, todayStr),
    [displayYear, todayStr],
  );

  // 折叠时严格显示：前两行 + 当前行 + 后两行（共 5 行，年初/年末边界自动补齐）
  const todayRowIndex = useMemo(() => {
    const idx = allRows.findIndex((row) => row.some((c) => c.isToday));
    return idx === -1 ? allRows.length - 1 : idx;
  }, [allRows]);

  const visibleRows = useMemo(() => {
    if (expanded) {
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
  }, [allRows, expanded, todayRowIndex]);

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
    for (const m of initialMemos) {
      if (!m.memoDate) continue;
      const cur = map.get(m.memoDate) ?? { done: 0, todo: 0, memos: 0 };
      cur.memos += 1;
      map.set(m.memoDate, cur);
    }
    return map;
  }, [tasks, initialMemos]);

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
        ? initialMemos.filter((m) => m.memoDate === selectedDate)
        : [],
    [initialMemos, selectedDate],
  );

  const toggleStatus = (id: number) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === id
          ? { ...t, status: t.status === "done" ? "todo" : "done" }
          : t,
      ),
    );
  };

  const giveUpOrDelete = (id: number) => {
    setTasks((prev) => {
      const target = prev.find((t) => t.id === id);
      if (!target) return prev;
      if (target.status === "giveup") {
        return prev.filter((t) => t.id !== id);
      }
      return prev.map((t) => (t.id === id ? { ...t, status: "giveup" } : t));
    });
  };

  const addTask = (status: "todo" | "done") => {
    const trimmed = newTaskText.trim();
    if (!trimmed || !selectedDate) return;
    setTasks((prev) => [
      ...prev,
      {
        id: Date.now(),
        taskDate: selectedDate,
        text: trimmed,
        status,
      },
    ]);
    setNewTaskText("");
  };

  const setDayEmoji = (date: string, emoji: string) => {
    setEmojis((prev) => {
      const next = { ...prev };
      const cleaned = emoji.trim();
      if (!cleaned) {
        delete next[date];
      } else {
        next[date] = cleaned;
      }
      return next;
    });
  };

  const convertMemoToTodo = (memo: DemoMemo) => {
    if (!selectedDate) return;
    setTasks((prev) => [
      ...prev,
      {
        id: Date.now(),
        taskDate: selectedDate,
        text: memo.title || memo.content.slice(0, 28),
        status: "todo",
        memoId: memo.id,
      },
    ]);
  };

  return (
    <div className="space-y-5">
      {/* Top control strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-muted">
          一年只是 36 个 10 天而已 · 当前显示
          {expanded ? `全年 ${allRows.length} 行` : "近 5 行"}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-hairline bg-surface px-3 text-[13px] font-medium text-ink transition-colors duration-150 hover:border-accent"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-4 w-4" />
                <span>收起近 5 行</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-4 w-4" />
                <span>展开全年</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(todayStr)}
            className="h-9 rounded-lg bg-accent px-3 text-[13px] font-medium text-white"
          >
            今日
          </button>
        </div>
      </div>

      {/* Vertical 10-per-row Decade Heatmap Card */}
      <div className="rounded-xl border border-hairline bg-surface p-3.5 md:p-5">
        <div className="mx-auto max-w-[420px]">
          {/* Column numbers 1..10 */}
          <div className="mb-2 grid grid-cols-[28px_repeat(10,minmax(0,1fr))] items-center gap-1.5 text-center text-[12px] text-muted tabular-nums">
            <span />
            {Array.from({ length: 10 }, (_, i) => (
              <span key={i + 1}>{i + 1}</span>
            ))}
          </div>

          {/* Decade rows */}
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

                  // Highlight border priority: Today > Holiday > Weekend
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

        {/* Legend matching original year semantics */}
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
            onClick={() => setSelectedDate(todayStr)}
            className="text-[13px] font-medium text-accent"
          >
            打开面板
          </button>
        </div>
        <ul className="mt-2 divide-y divide-hairline">
          {tasks
            .filter((t) => t.taskDate === todayStr && t.status !== "giveup")
            .map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-2.5">
                <button
                  type="button"
                  onClick={() => toggleStatus(t.id)}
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
              </li>
            ))}
        </ul>
      </div>

      {/* Day Task + Emoji Picker + Linked Memo Bottom Sheet */}
      <BottomSheet
        open={Boolean(selectedDate)}
        onClose={() => setSelectedDate(null)}
        title={
          selectedMeta
            ? `${selectedMeta.date} ${selectedMeta.weekday}`
            : ""
        }
      >
        {selectedDate && selectedMeta && (
          <div className="space-y-5">
            {/* Lunar + Holiday + Custom Emoji Input */}
            <div className="flex items-center justify-between gap-3 rounded-xl bg-subtle/60 p-3">
              <div className="flex items-center gap-3">
                <input
                  type="text"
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
                  <p className="mt-0.5 text-muted">
                    输入或下方点选 Emoji 显示在热力图格子上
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

            {/* One-tap Emoji Picker Row */}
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

            {/* Quick add bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addTask("todo");
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                placeholder="做点什么呢..."
                className="h-11 flex-1 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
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

            {/* TODO / DONE / GIVE UP sections */}
            {(["todo", "done", "giveup"] as const).map((statusKey) => {
              const group = dayTasks.filter((t) => t.status === statusKey);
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
                  {group.length === 0 ? (
                    <p className="text-[13px] text-muted/70">暂无记录</p>
                  ) : (
                    <ul className="divide-y divide-hairline rounded-lg border border-hairline bg-canvas px-3">
                      {group.map((t) => (
                        <li
                          key={t.id}
                          className="flex items-center justify-between gap-2 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => toggleStatus(t.id)}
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
                              className={`truncate text-[15px] ${
                                t.status === "done" || t.status === "giveup"
                                  ? "text-muted line-through"
                                  : "text-ink"
                              }`}
                            >
                              {t.text}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => giveUpOrDelete(t.id)}
                            title={
                              t.status === "giveup" ? "彻底删除" : "放弃此项"
                            }
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-[#ef4444]"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}

            {/* Linked MEMO section */}
            <div className="space-y-2 border-t border-hairline pt-4">
              <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-accent">
                <StickyNote className="h-4 w-4" />
                <span>MEMO 关联备忘（{dayMemos.length}）</span>
              </h3>
              {dayMemos.length === 0 ? (
                <p className="text-[13px] text-muted">
                  当天暂无绑定日期的备忘录。在备忘录里点快捷日期即可同步到这里。
                </p>
              ) : (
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
                          onClick={() => convertMemoToTodo(memo)}
                          className="text-[13px] font-medium text-accent"
                        >
                          转为当日 TODO
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
