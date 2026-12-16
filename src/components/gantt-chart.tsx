"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, Crosshair, Plus, Trash2 } from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";

export type GanttStageItem = {
  id: number;
  name: string;
  track: "construction" | "procurement" | string;
  status: "pending" | "in_progress" | "completed" | "delayed" | string;
  plannedStart: string | null;
  plannedEnd: string | null;
  actualStart: string | null;
  actualEnd: string | null;
  progress: number;
  isPublic: boolean;
  notes?: string | null;
};

export type LinkedDiaryRef = {
  id: number;
  stageId: number | null;
  entryDate: string;
  roomName: string;
  title: string;
};

type ZoomMode = "biweek" | "month";

function getLocalTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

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

const STATUS_LABEL: Record<string, string> = {
  completed: "已验收",
  in_progress: "进行中",
  delayed: "已延期",
  pending: "待开工",
};

export function GanttChart({
  stages,
  diaries = [],
  editable = false,
  onChanged,
}: {
  stages: GanttStageItem[];
  diaries?: LinkedDiaryRef[];
  editable?: boolean;
  onChanged?: () => Promise<void>;
}) {
  const [today, setToday] = useState<string>("2026-12-07");
  const [zoom, setZoom] = useState<ZoomMode>("biweek");
  const [selected, setSelected] = useState<GanttStageItem | null>(null);
  const [creating, setCreating] = useState(false);

  // Edit / Create form state
  const [formName, setFormName] = useState("");
  const [formTrack, setFormTrack] = useState<"construction" | "procurement">(
    "construction",
  );
  const [formStatus, setFormStatus] = useState<
    "pending" | "in_progress" | "completed" | "delayed"
  >("pending");
  const [formPlannedStart, setFormPlannedStart] = useState("");
  const [formPlannedEnd, setFormPlannedEnd] = useState("");
  const [formActualStart, setFormActualStart] = useState("");
  const [formActualEnd, setFormActualEnd] = useState("");
  const [formProgress, setFormProgress] = useState(0);
  const [formPublic, setFormPublic] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setToday(getLocalTodayYmd());
  }, []);

  const dayWidth = zoom === "biweek" ? 28 : 14;

  const { startDate, totalDays, ticks } = useMemo(() => {
    const allDates = stages.flatMap((s) =>
      [s.plannedStart, s.plannedEnd, s.actualStart, s.actualEnd].filter(
        Boolean,
      ) as string[],
    );
    allDates.push(today);
    const minStr = allDates.reduce((a, b) => (a < b ? a : b));
    const maxStr = allDates.reduce((a, b) => (a > b ? a : b));

    const start = addDays(minStr, -4);
    const end = addDays(maxStr, 14);
    const span = Math.max(diffDays(start, end), 35);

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

  const openStage = (stage: GanttStageItem) => {
    setCreating(false);
    setSelected(stage);
    setFormError(null);
    setFormName(stage.name);
    setFormTrack(
      stage.track === "procurement" ? "procurement" : "construction",
    );
    setFormStatus(
      stage.status === "completed" ||
        stage.status === "in_progress" ||
        stage.status === "delayed"
        ? stage.status
        : "pending",
    );
    setFormPlannedStart(stage.plannedStart ?? "");
    setFormPlannedEnd(stage.plannedEnd ?? "");
    setFormActualStart(stage.actualStart ?? "");
    setFormActualEnd(stage.actualEnd ?? "");
    setFormProgress(stage.progress);
    setFormPublic(stage.isPublic);
  };

  const openCreate = () => {
    setSelected(null);
    setCreating(true);
    setFormError(null);
    setFormName("");
    setFormTrack("construction");
    setFormStatus("pending");
    setFormPlannedStart(today);
    setFormPlannedEnd(addDays(today, 7));
    setFormActualStart("");
    setFormActualEnd("");
    setFormProgress(0);
    setFormPublic(true);
  };

  const closeSheet = () => {
    setSelected(null);
    setCreating(false);
  };

  const handleSaveStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      setFormError("请输入工序名称");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        name: formName.trim(),
        track: formTrack,
        status: formStatus,
        plannedStart: formPlannedStart || null,
        plannedEnd: formPlannedEnd || null,
        actualStart: formActualStart || null,
        actualEnd: formActualEnd || null,
        progress: Number(formProgress) || 0,
        isPublic: formPublic,
      };

      const url = creating ? "/api/stages" : `/api/stages/${selected!.id}`;
      const method = creating ? "POST" : "PATCH";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || "保存工序失败");
        setSaving(false);
        return;
      }
      if (onChanged) await onChanged();
      closeSheet();
    } catch {
      setFormError("网络异常，请稍后重试");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStage = async () => {
    if (!selected) return;
    if (!window.confirm(`确定删除工序「${selected.name}」吗？`)) return;

    setDeleting(true);
    setFormError(null);
    try {
      const res = await fetch(`/api/stages/${selected.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setFormError(data.error || "删除工序失败");
        setDeleting(false);
        return;
      }
      if (onChanged) await onChanged();
      closeSheet();
    } catch {
      setFormError("网络异常，删除失败");
    } finally {
      setDeleting(false);
    }
  };

  const construction = stages.filter((s) => s.track !== "procurement");
  const procurement = stages.filter((s) => s.track === "procurement");

  const renderGroup = (title: string, items: GanttStageItem[]) => (
    <div key={title}>
      <div className="flex border-b border-hairline bg-subtle/60">
        <div className="sticky left-0 z-20 w-[116px] shrink-0 border-r border-hairline bg-subtle px-3 py-2 text-[12px] font-semibold text-muted md:w-[208px]">
          {title}
        </div>
        <div style={{ width: timelineWidth }} className="shrink-0" />
      </div>

      {items.length === 0 ? (
        <div className="flex border-b border-hairline">
          <div className="sticky left-0 z-20 w-[116px] shrink-0 border-r border-hairline bg-surface px-3 py-3 text-[12px] text-muted md:w-[208px]">
            暂无工序
          </div>
          <div style={{ width: timelineWidth }} className="h-[42px] shrink-0" />
        </div>
      ) : (
        items.map((stage) => {
          const hasPlanned = Boolean(stage.plannedStart && stage.plannedEnd);
          const pLeft = hasPlanned
            ? diffDays(startDate, stage.plannedStart!) * dayWidth
            : 0;
          const pWidth = hasPlanned
            ? Math.max(
                (diffDays(stage.plannedStart!, stage.plannedEnd!) + 1) *
                  dayWidth,
                dayWidth,
              )
            : 0;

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
              onClick={() => openStage(stage)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openStage(stage);
                }
              }}
              className="flex cursor-pointer border-b border-hairline transition-colors duration-150 hover:bg-subtle/40"
            >
              <div className="sticky left-0 z-20 flex w-[116px] shrink-0 flex-col justify-center border-r border-hairline bg-surface px-3 py-2.5 md:w-[208px]">
                <span className="truncate text-[13px] font-medium text-ink">
                  {stage.name}
                </span>
                <span className="mt-0.5 text-[12px] text-muted tabular-nums">
                  {STATUS_LABEL[stage.status] ?? "待开工"} · {stage.progress}%
                </span>
              </div>

              <div
                style={{ width: timelineWidth }}
                className="relative h-[54px] shrink-0"
              >
                <div
                  style={{ left: todayOffsetPx }}
                  className="pointer-events-none absolute inset-y-0 z-10 w-[1.5px] bg-accent/70"
                />

                {!hasPlanned && !hasActual && (
                  <span
                    style={{ left: Math.max(todayOffsetPx + 10, 12) }}
                    className="absolute top-[18px] text-[12px] text-muted/70"
                  >
                    {editable ? "点击设置周期" : "待排期"}
                  </span>
                )}

                {hasPlanned && (
                  <div
                    style={{ left: pLeft, width: pWidth }}
                    className="absolute top-[14px] h-[26px] rounded-md border border-hairline bg-subtle"
                    title={`计划：${stage.plannedStart} 至 ${stage.plannedEnd}`}
                  />
                )}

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
        })
      )}
    </div>
  );

  const linkedDiaries = selected
    ? diaries.filter((d) => d.stageId === selected.id)
    : [];

  return (
    <div className="space-y-3">
      {/* Controls strip */}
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={scrollToToday}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 text-[13px] font-medium text-ink transition-colors duration-150 hover:border-accent"
          >
            <Crosshair className="h-4 w-4 text-accent" />
            <span>定位今天</span>
          </button>

          {editable && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex h-10 items-center gap-1 rounded-lg bg-accent px-3 text-[13px] font-medium text-white transition-opacity duration-150 hover:opacity-90"
            >
              <Plus className="h-4 w-4" />
              <span>新增工序</span>
            </button>
          )}
        </div>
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
        <div ref={scrollRef} className="overflow-x-auto overscroll-x-contain">
          <div style={{ width: timelineWidth + 208 }} className="min-w-full">
            <div className="flex border-b border-hairline bg-surface">
              <div className="sticky left-0 z-30 flex w-[116px] shrink-0 items-center border-r border-hairline bg-surface px-3 py-2.5 text-[12px] font-semibold text-muted md:w-[208px]">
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

      {/* Stage detail / edit Bottom Sheet */}
      <BottomSheet
        open={Boolean(selected) || creating}
        onClose={closeSheet}
        title={
          creating
            ? "新增工序排期"
            : editable
              ? "编辑工序排期"
              : (selected?.name ?? "")
        }
      >
        {editable ? (
          <form
            onSubmit={handleSaveStage}
            autoComplete="off"
            className="space-y-4"
          >
            <div>
              <label className="block text-[13px] font-medium text-muted">
                工序名称
              </label>
              <input
                type="text"
                autoComplete="off"
                data-form-type="other"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="例如：水电改造与验收、阳台封窗生产"
                className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-medium text-muted">
                  所属轨道
                </label>
                <select
                  value={formTrack}
                  onChange={(e) =>
                    setFormTrack(
                      e.target.value === "procurement"
                        ? "procurement"
                        : "construction",
                    )
                  }
                  className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                >
                  <option value="construction">现场硬装施工</option>
                  <option value="procurement">主材与定制排期</option>
                </select>
              </div>

              <div>
                <label className="block text-[13px] font-medium text-muted">
                  当前状态
                </label>
                <select
                  value={formStatus}
                  onChange={(e) =>
                    setFormStatus(
                      e.target.value as
                        | "pending"
                        | "in_progress"
                        | "completed"
                        | "delayed",
                    )
                  }
                  className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                >
                  <option value="pending">待开工</option>
                  <option value="in_progress">进行中</option>
                  <option value="completed">已验收</option>
                  <option value="delayed">已延期</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-medium text-muted">
                  计划开始
                </label>
                <input
                  type="date"
                  value={formPlannedStart}
                  onChange={(e) => setFormPlannedStart(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-muted">
                  计划结束
                </label>
                <input
                  type="date"
                  value={formPlannedEnd}
                  onChange={(e) => setFormPlannedEnd(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-medium text-muted">
                  实际开始（选填）
                </label>
                <input
                  type="date"
                  value={formActualStart}
                  onChange={(e) => setFormActualStart(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-muted">
                  实际结束（选填）
                </label>
                <input
                  type="date"
                  value={formActualEnd}
                  onChange={(e) => setFormActualEnd(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-medium text-muted">完成进度</span>
                <span className="font-semibold text-ink tabular-nums">
                  {formProgress}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={formProgress}
                onChange={(e) => setFormProgress(Number(e.target.value))}
                className="mt-2 w-full accent-[var(--accent)]"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-hairline bg-canvas px-3.5 py-3">
              <span className="text-[15px] font-medium text-ink">
                在公开进度页显示
              </span>
              <input
                type="checkbox"
                checked={formPublic}
                onChange={(e) => setFormPublic(e.target.checked)}
                className="h-5 w-5 accent-[var(--accent)]"
              />
            </label>

            {formError && (
              <p role="alert" className="text-[13px] font-medium text-warn">
                {formError}
              </p>
            )}

            <div className="flex items-center gap-2.5 pt-2">
              {selected && !creating && (
                <button
                  type="button"
                  onClick={handleDeleteStage}
                  disabled={deleting || saving}
                  className="inline-flex h-11 items-center justify-center gap-1 rounded-lg border border-hairline px-3.5 text-[13px] font-medium text-warn hover:border-warn disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>{deleting ? "删除中..." : "删除"}</span>
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="flex h-11 flex-1 items-center justify-center rounded-lg bg-accent text-[15px] font-medium text-white transition-opacity duration-150 hover:opacity-90 disabled:opacity-50"
              >
                {saving ? "保存中..." : creating ? "创建工序" : "保存排期"}
              </button>
            </div>
          </form>
        ) : (
          selected && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-subtle/70 p-3.5 text-[13px] tabular-nums">
                <div>
                  <span className="block text-muted">计划工期</span>
                  <span className="mt-0.5 block font-medium text-ink">
                    {selected.plannedStart && selected.plannedEnd
                      ? `${selected.plannedStart} 至 ${selected.plannedEnd}`
                      : "待排期"}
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
                  <span className="text-muted">
                    当前状态：{STATUS_LABEL[selected.status] ?? "待开工"}
                  </span>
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
                  <p className="py-4 text-center text-[13px] text-muted">
                    该阶段暂未发布公开日记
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
          )
        )}
      </BottomSheet>
    </div>
  );
}
