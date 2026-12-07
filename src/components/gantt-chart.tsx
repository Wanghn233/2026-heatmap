"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, Crosshair } from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import {
  DEMO_DIARIES,
  DEMO_TODAY,
  type DemoStage,
} from "@/lib/demo-data";

type ZoomMode = "biweek" | "month";

function parseYmd(ymd: string): number {
  return Date.parse(`${ymd}T00:00:00Z`);
}

function diffDays(a: string, b: string): number {
  return Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
}

function addDays(ymd: string, days: number): string {
  const d = new Date(parseYmd(ymd) + days * 86400000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function formatShortMd(ymd: string): string {
  const [, m, d] = ymd.split("-");
  return `${Number(m)}/${Number(d)}`;
}

const STATUS_LABEL: Record<DemoStage["status"], string> = {
  completed: "已验收",
  in_progress: "进行中",
  delayed: "已延期",
  pending: "待开工",
};

export function GanttChart({
  stages,
  today = DEMO_TODAY,
}: {
  stages: DemoStage[];
  today?: string;
}) {
  const [zoom, setZoom] = useState<ZoomMode>("biweek");
  const [selected, setSelected] = useState<DemoStage | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const dayWidth = zoom === "biweek" ? 28 : 14;

  const { startDate, totalDays, ticks } = useMemo(() => {
    const allDates = stages.flatMap((s) =>
      [s.plannedStart, s.plannedEnd, s.actualStart, s.actualEnd].filter(
        Boolean,
      ) as string[],
    );
    const minStr = allDates.length
      ? allDates.reduce((a, b) => (a < b ? a : b))
      : today;
    const maxStr = allDates.length
      ? allDates.reduce((a, b) => (a > b ? a : b))
      : addDays(today, 30);

    const start = addDays(minStr, -3);
    const end = addDays(maxStr, 7);
    const span = Math.max(diffDays(start, end), 30);

    const step = zoom === "biweek" ? 3 : 7;
    const tickList: { offset: number; label: string }[] = [];
    for (let i = 0; i <= span; i += step) {
      tickList.push({
        offset: i,
        label: formatShortMd(addDays(start, i)),
      });
    }
    return { startDate: start, totalDays: span, ticks: tickList };
  }, [stages, today, zoom]);

  const todayOffsetPx = diffDays(startDate, today) * dayWidth;
  const timelineWidth = totalDays * dayWidth;

  const scrollToToday = () => {
    const el = scrollRef.current;
    if (!el) return;
    const target = Math.max(todayOffsetPx - el.clientWidth * 0.38, 0);
    el.scrollTo({ left: target, behavior: "smooth" });
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollLeft = Math.max(todayOffsetPx - el.clientWidth * 0.35, 0);
  }, [todayOffsetPx]);

  const construction = stages.filter((s) => s.track === "construction");
  const procurement = stages.filter((s) => s.track === "procurement");

  const renderGroup = (title: string, items: DemoStage[]) => (
    <div key={title}>
      <div className="flex border-b border-hairline bg-subtle/60">
        <div className="sticky left-0 z-20 w-[112px] shrink-0 border-r border-hairline bg-subtle px-3 py-2 text-[12px] font-semibold text-muted md:w-[208px]">
          {title}
        </div>
        <div style={{ width: timelineWidth }} className="shrink-0" />
      </div>

      {items.map((stage) => {
        const pLeft = diffDays(startDate, stage.plannedStart) * dayWidth;
        const pWidth = Math.max(
          (diffDays(stage.plannedStart, stage.plannedEnd) + 1) * dayWidth,
          dayWidth,
        );

        const actualEndOrToday =
          stage.actualEnd ?? (stage.actualStart ? today : null);
        const hasActual = Boolean(stage.actualStart && actualEndOrToday);
        const aLeft = stage.actualStart
          ? diffDays(startDate, stage.actualStart) * dayWidth
          : 0;
        const aWidth =
          stage.actualStart && actualEndOrToday
            ? Math.max(
                (diffDays(stage.actualStart, actualEndOrToday) + 1) * dayWidth,
                dayWidth,
              )
            : 0;

        const barColor =
          stage.status === "completed"
            ? "bg-done"
            : stage.status === "delayed"
              ? "bg-warn"
              : "bg-accent";

        return (
          <div
            key={stage.id}
            onClick={() => setSelected(stage)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setSelected(stage);
              }
            }}
            className="flex cursor-pointer border-b border-hairline transition-colors duration-150 hover:bg-subtle/40"
          >
            {/* Pinned left task name */}
            <div className="sticky left-0 z-20 flex w-[112px] shrink-0 flex-col justify-center border-r border-hairline bg-surface px-3 py-2.5 md:w-[208px]">
              <span className="truncate text-[13px] font-medium text-ink">
                {stage.name}
              </span>
              <span className="mt-0.5 text-[12px] text-muted tabular-nums">
                {STATUS_LABEL[stage.status]} · {stage.progress}%
              </span>
            </div>

            {/* Timeline track */}
            <div
              style={{ width: timelineWidth }}
              className="relative h-[54px] shrink-0"
            >
              {/* Today vertical line */}
              <div
                style={{ left: todayOffsetPx }}
                className="pointer-events-none absolute inset-y-0 z-10 w-[1.5px] bg-accent/70"
              />

              {/* Planned bar (bottom subtle layer) */}
              <div
                style={{ left: pLeft, width: pWidth }}
                className="absolute top-[14px] h-[26px] rounded-md border border-hairline bg-subtle"
                title={`计划：${stage.plannedStart} 至 ${stage.plannedEnd}`}
              />

              {/* Actual bar (foreground solid layer) */}
              {hasActual && (
                <div
                  style={{ left: aLeft, width: aWidth }}
                  className={`absolute top-[18px] h-[18px] rounded-[4px] ${barColor} transition-[width] duration-200`}
                  title={`实际：${stage.actualStart} 至 ${actualEndOrToday}`}
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  const linkedDiaries = selected
    ? DEMO_DIARIES.filter((d) => d.stageId === selected.id)
    : [];

  return (
    <div className="space-y-3">
      {/* Controls strip: single-thumb segmented zoom + jump to today */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-hairline bg-surface p-0.5">
          <button
            type="button"
            onClick={() => setZoom("biweek")}
            className={`h-9 rounded-md px-3 text-[13px] font-medium transition-colors duration-150 ${
              zoom === "biweek"
                ? "bg-accent text-white"
                : "text-muted hover:text-ink"
            }`}
          >
            双周视图
          </button>
          <button
            type="button"
            onClick={() => setZoom("month")}
            className={`h-9 rounded-md px-3 text-[13px] font-medium transition-colors duration-150 ${
              zoom === "month"
                ? "bg-accent text-white"
                : "text-muted hover:text-ink"
            }`}
          >
            月视图
          </button>
        </div>

        <button
          type="button"
          onClick={scrollToToday}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 text-[13px] font-medium text-ink transition-colors duration-150 hover:border-accent"
        >
          <Crosshair className="h-4 w-4 text-accent" />
          <span>定位今天</span>
        </button>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm border border-hairline bg-subtle" />
          计划工期
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-accent" />
          进行中
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-done" />
          已验收
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-warn" />
          已延期
        </span>
      </div>

      {/* Scrollable Gantt Surface */}
      <div className="overflow-hidden rounded-xl border border-hairline bg-surface">
        <div
          ref={scrollRef}
          className="overflow-x-auto overscroll-x-contain"
        >
          <div style={{ width: timelineWidth + 208 }} className="min-w-full">
            {/* Sticky timeline header */}
            <div className="flex border-b border-hairline bg-surface">
              <div className="sticky left-0 z-30 flex w-[112px] shrink-0 items-center border-r border-hairline bg-surface px-3 py-2.5 text-[12px] font-semibold text-muted md:w-[208px]">
                工序名称
              </div>
              <div
                style={{ width: timelineWidth }}
                className="relative h-[38px] shrink-0"
              >
                {ticks.map((t) => (
                  <span
                    key={t.offset}
                    style={{ left: t.offset * dayWidth }}
                    className="absolute top-2.5 -translate-x-1/2 text-[12px] text-muted tabular-nums"
                  >
                    {t.label}
                  </span>
                ))}
                <span
                  style={{ left: todayOffsetPx }}
                  className="absolute top-0 bottom-0 w-[1.5px] bg-accent"
                />
              </div>
            </div>

            {renderGroup("现场硬装施工", construction)}
            {renderGroup("主材与定制排期", procurement)}
          </div>
        </div>
      </div>

      {/* Stage detail Bottom Sheet */}
      <BottomSheet
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ""}
      >
        {selected && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-subtle/70 p-3.5 text-[13px] tabular-nums">
              <div>
                <span className="block text-muted">计划工期</span>
                <span className="mt-0.5 block font-medium text-ink">
                  {selected.plannedStart} 至 {selected.plannedEnd}
                </span>
              </div>
              <div>
                <span className="block text-muted">实际工期</span>
                <span className="mt-0.5 block font-medium text-ink">
                  {selected.actualStart
                    ? `${selected.actualStart} 至 ${selected.actualEnd ?? "进行中"}`
                    : "尚未开工"}
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="text-muted">当前状态：{STATUS_LABEL[selected.status]}</span>
                <span className="font-medium text-ink tabular-nums">
                  {selected.progress}%
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-subtle">
                <div
                  className={`h-full rounded-full ${
                    selected.status === "completed"
                      ? "bg-done"
                      : selected.status === "delayed"
                        ? "bg-warn"
                        : "bg-accent"
                  }`}
                  style={{ width: `${Math.max(selected.progress, 4)}%` }}
                />
              </div>
            </div>

            {selected.notes && (
              <p className="text-[15px] leading-relaxed text-ink">
                {selected.notes}
              </p>
            )}

            <div className="border-t border-hairline pt-4">
              <h3 className="flex items-center gap-1.5 text-[15px] font-semibold text-ink">
                <Calendar className="h-4 w-4 text-accent" />
                <span>关联施工日记（{linkedDiaries.length}）</span>
              </h3>
              {linkedDiaries.length === 0 ? (
                <p className="mt-2 text-[13px] text-muted">
                  该阶段暂未发布公开日记。
                </p>
              ) : (
                <ul className="mt-2.5 divide-y divide-hairline">
                  {linkedDiaries.map((d) => (
                    <li key={d.id} className="py-2.5 first:pt-0">
                      <p className="text-[13px] text-muted tabular-nums">
                        {d.entryDate} · {d.roomName}
                      </p>
                      <p className="mt-0.5 text-[15px] font-medium text-ink">
                        {d.title}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
