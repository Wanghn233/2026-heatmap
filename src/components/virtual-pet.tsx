"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Droplets,
  Eye,
  EyeOff,
  Flower2,
  HandHeart,
  Pencil,
  Sparkles,
  Utensils,
  X,
} from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { useStudioUser } from "@/components/studio-user-context";
import { readLocalCache, writeLocalCache } from "@/lib/local-cache";
import {
  getPetSpriteUrl,
  PET_DAILY_LIMITS,
  PET_DEW_COSTS,
  PET_STAGE_DEFS,
  pickPetSpeech,
  type PetLogItem,
  type PetPayload,
} from "@/lib/pet-shared";

const POS_STORAGE_KEY = "shiguang_pet_pos_v1";
const PET_SIZE = 78;
const EDGE_MARGIN = 8;
const TOP_SAFE = 68;
const BOTTOM_SAFE = 148;

type StoredPos = {
  side: "left" | "right";
  yRatio: number;
  hidden: boolean;
};

type PetSnapshot = {
  pet: PetPayload | null;
  logs: PetLogItem[];
};

function clampY(y: number, vh: number): number {
  const maxY = Math.max(TOP_SAFE, vh - BOTTOM_SAFE - PET_SIZE);
  return Math.max(TOP_SAFE, Math.min(maxY, y));
}

function formatShortTime(iso: string): string {
  try {
    const dt = new Date(iso);
    const now = new Date();
    const diffMin = Math.floor((now.getTime() - dt.getTime()) / 60_000);
    if (diffMin < 1) return "刚刚";
    if (diffMin < 60) return `${diffMin}分钟前`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}小时前`;
    return `${dt.getMonth() + 1}/${dt.getDate()}`;
  } catch {
    return "";
  }
}

export function VirtualPet() {
  const { user1Name, user2Name } = useStudioUser();
  const [pet, setPet] = useState<PetPayload | null>(null);
  const [logs, setLogs] = useState<PetLogItem[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Position & drag state
  const [mounted, setMounted] = useState(false);
  const [side, setSide] = useState<"left" | "right">("right");
  const [hidden, setHidden] = useState(false);
  const [coords, setCoords] = useState<{ x: number; y: number }>({
    x: 0,
    y: 300,
  });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  // Visual feedback state
  const [speech, setSpeech] = useState<string | null>(null);
  const [bouncing, setBouncing] = useState(false);
  const [particleKey, setParticleKey] = useState(0);
  const [particleText, setParticleText] = useState("💙");
  const speechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Interaction & rename state
  const [acting, setActing] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [savingName, setSavingName] = useState(false);

  const showSpeech = useCallback((text: string, durationMs = 4200) => {
    setSpeech(text);
    if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
    speechTimerRef.current = setTimeout(() => {
      setSpeech(null);
    }, durationMs);
  }, []);

  const triggerBounce = useCallback((emoji = "💙") => {
    setBouncing(false);
    setParticleText(emoji);
    requestAnimationFrame(() => {
      setBouncing(true);
      setParticleKey((k) => k + 1);
    });
    setTimeout(() => setBouncing(false), 450);
  }, []);

  const computeSnappedCoords = useCallback(
    (targetSide: "left" | "right", yRatio: number, isHidden: boolean) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const y = clampY(yRatio * vh, vh);
      const x = isHidden
        ? targetSide === "left"
          ? -PET_SIZE + 26
          : vw - 26
        : targetSide === "left"
          ? EDGE_MARGIN
          : vw - PET_SIZE - EDGE_MARGIN;
      return { x, y };
    },
    [],
  );

  const savePos = useCallback(
    (nextSide: "left" | "right", y: number, nextHidden: boolean) => {
      const vh = Math.max(window.innerHeight, 1);
      const yRatio = Math.max(0.08, Math.min(0.85, y / vh));
      const payload: StoredPos = {
        side: nextSide,
        yRatio,
        hidden: nextHidden,
      };
      try {
        window.localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore storage errors
      }
    },
    [],
  );

  const fetchPet = useCallback(async () => {
    try {
      const res = await fetch("/api/pet", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.pet) {
        setPet(data.pet);
        setLogs(Array.isArray(data.logs) ? data.logs : []);
        writeLocalCache<PetSnapshot>("pet_snapshot", {
          pet: data.pet,
          logs: Array.isArray(data.logs) ? data.logs : [],
        });
      }
    } catch {
      // Silently ignore network errors
    }
  }, []);

  // Init position & load cached/live pet
  useEffect(() => {
    let initial: StoredPos = { side: "right", yRatio: 0.62, hidden: false };
    try {
      const raw = window.localStorage.getItem(POS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredPos>;
        initial = {
          side: parsed.side === "left" ? "left" : "right",
          yRatio:
            typeof parsed.yRatio === "number" && Number.isFinite(parsed.yRatio)
              ? parsed.yRatio
              : 0.62,
          hidden: Boolean(parsed.hidden),
        };
      }
    } catch {
      // Ignore parse errors
    }

    setSide(initial.side);
    setHidden(initial.hidden);
    setCoords(
      computeSnappedCoords(initial.side, initial.yRatio, initial.hidden),
    );
    setMounted(true);

    const cached = readLocalCache<PetSnapshot>("pet_snapshot");
    if (cached?.pet) {
      setPet(cached.pet);
      setLogs(cached.logs ?? []);
    }
    fetchPet();

    const handleResize = () => {
      setCoords((prev) => {
        const vh = Math.max(window.innerHeight, 1);
        const yRatio = prev.y / vh;
        return computeSnappedCoords(side, yRatio, hidden);
      });
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchPet();
      }
    };
    const handleCustomRefresh = () => {
      fetchPet();
    };

    window.addEventListener("resize", handleResize);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pet:refresh", handleCustomRefresh);
    return () => {
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pet:refresh", handleCustomRefresh);
      if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep coords synced when resize happens with latest side/hidden
  useEffect(() => {
    if (!mounted) return;
    const onResize = () => {
      setCoords((prev) => {
        const vh = Math.max(window.innerHeight, 1);
        return computeSnappedCoords(side, prev.y / vh, hidden);
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [mounted, side, hidden, computeSnappedCoords]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: coords.x,
      origY: coords.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) >= 6) {
      d.moved = true;
      setIsDragging(true);
      setSpeech(null);
    }
    if (d.moved) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const nx = Math.max(-16, Math.min(vw - PET_SIZE + 16, d.origX + dx));
      const ny = clampY(d.origY + dy, vh);
      setCoords({ x: nx, y: ny });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (!d.moved) {
      setIsDragging(false);
      if (hidden) {
        const vh = Math.max(window.innerHeight, 1);
        const nextCoords = computeSnappedCoords(side, coords.y / vh, false);
        setHidden(false);
        setCoords(nextCoords);
        savePos(side, nextCoords.y, false);
        triggerBounce("✨");
        if (pet) {
          showSpeech(
            pickPetSpeech(
              pet.visualMood,
              pet.stageInfo.stage,
              pet.hunger,
              pet.cleanliness,
            ),
          );
        }
        return;
      }

      triggerBounce("💙");
      setFeedback(null);
      setSheetOpen(true);
      fetchPet();
      return;
    }

    setIsDragging(false);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const centerX = coords.x + PET_SIZE / 2;
    const nextSide: "left" | "right" = centerX < vw / 2 ? "left" : "right";
    const snappedY = clampY(coords.y, vh);
    const nextHidden = false;
    const snappedX =
      nextSide === "left" ? EDGE_MARGIN : vw - PET_SIZE - EDGE_MARGIN;
    setSide(nextSide);
    setHidden(nextHidden);
    setCoords({ x: snappedX, y: snappedY });
    savePos(nextSide, snappedY, nextHidden);
    if (pet) {
      showSpeech(
        pickPetSpeech(
          pet.visualMood,
          pet.stageInfo.stage,
          pet.hunger,
          pet.cleanliness,
        ),
        3200,
      );
    }
  };

  const toggleHide = () => {
    const nextHidden = !hidden;
    const vh = Math.max(window.innerHeight, 1);
    const nextCoords = computeSnappedCoords(side, coords.y / vh, nextHidden);
    setHidden(nextHidden);
    setCoords(nextCoords);
    savePos(side, nextCoords.y, nextHidden);
    if (nextHidden) {
      setSheetOpen(false);
      setSpeech(null);
    }
  };

  const handleInteract = async (
    action: "pat" | "clean" | "feed_dew" | "cure_lotus",
  ) => {
    if (acting) return;
    setActing(action);
    setFeedback(null);
    try {
      const res = await fetch("/api/pet/interact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "操作失败" });
      } else {
        if (data.pet) {
          setPet(data.pet);
          setLogs(Array.isArray(data.logs) ? data.logs : logs);
          writeLocalCache<PetSnapshot>("pet_snapshot", {
            pet: data.pet,
            logs: Array.isArray(data.logs) ? data.logs : logs,
          });
        }
        setFeedback({ type: "ok", text: data.message || "互动成功" });
        triggerBounce(action === "clean" ? "🫧" : action === "cure_lotus" ? "🪷" : "💙");
      }
    } catch {
      setFeedback({ type: "err", text: "网络开小差了，请重试" });
    } finally {
      setActing(null);
    }
  };

  const handleSaveName = async () => {
    const trimmed = nameInput.trim();
    if (!trimmed || savingName) return;
    setSavingName(true);
    try {
      const res = await fetch("/api/pet", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json();
      if (res.ok && data.pet) {
        setPet(data.pet);
        setLogs(Array.isArray(data.logs) ? data.logs : logs);
        writeLocalCache<PetSnapshot>("pet_snapshot", {
          pet: data.pet,
          logs: Array.isArray(data.logs) ? data.logs : logs,
        });
        setEditingName(false);
        setFeedback({ type: "ok", text: `已改名为「${trimmed}」` });
      } else {
        setFeedback({ type: "err", text: data.error || "改名失败" });
      }
    } catch {
      setFeedback({ type: "err", text: "改名失败，请重试" });
    } finally {
      setSavingName(false);
    }
  };

  const resolveUserName = (userId: string) => {
    if (userId === "user1") return user1Name;
    if (userId === "user2") return user2Name;
    return "花宝";
  };

  if (!mounted || !pet) return null;

  const patLeft = Math.max(0, PET_DAILY_LIMITS.pat - pet.todayCounts.pat);
  const cleanLeft = Math.max(0, PET_DAILY_LIMITS.clean - pet.todayCounts.clean);

  const moodMeta =
    pet.visualMood === "sick"
      ? {
          label: "有点虚弱",
          badge: "bg-rose-500/15 text-rose-600 dark:text-rose-300",
          dot: "bg-rose-500",
        }
      : pet.visualMood === "hungry"
        ? {
            label: pet.hunger < 40 ? "肚子饿啦" : "想被照顾",
            badge: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
            dot: "bg-amber-500",
          }
        : {
            label: "元气满满",
            badge: "bg-sky-500/15 text-sky-600 dark:text-sky-300",
            dot: null,
          };

  return (
    <>
      {/* Draggable floating 2D pet */}
      <div
        role="button"
        tabIndex={0}
        aria-label={`${pet.name}，点击查看状态，可拖动`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setSheetOpen(true);
          }
        }}
        style={{
          transform: `translate3d(${coords.x}px, ${coords.y}px, 0) scale(${
            isDragging ? 1.07 : 1
          })`,
          width: PET_SIZE,
          height: PET_SIZE,
        }}
        className={`fixed top-0 left-0 z-40 touch-none select-none cursor-grab active:cursor-grabbing ${
          isDragging
            ? ""
            : "transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        } ${hidden ? "opacity-80" : "opacity-100"}`}
      >
        {/* Speech bubble */}
        {speech && !hidden && !isDragging && (
          <div
            className={`pointer-events-none absolute -top-2 w-max max-w-[190px] -translate-y-full rounded-2xl border border-sky-200/80 bg-surface/95 px-3 py-1.5 text-[12px] leading-snug text-ink shadow-md backdrop-blur-md dark:border-sky-500/30 ${
              side === "right" ? "right-0" : "left-0"
            }`}
          >
            {speech}
          </div>
        )}

        {/* Rising particle */}
        {particleKey > 0 && (
          <span
            key={particleKey}
            aria-hidden="true"
            className="animate-pet-particle pointer-events-none absolute top-1 left-1/2 text-[18px]"
          >
            {particleText}
          </span>
        )}

        {/* Status attention dot */}
        {moodMeta.dot && !hidden && (
          <span
            aria-hidden="true"
            className={`absolute top-1.5 right-1.5 z-10 h-2.5 w-2.5 rounded-full ring-2 ring-surface ${moodMeta.dot} animate-pulse`}
          />
        )}

        {/* Sprite image */}
        <div
          className={`h-full w-full ${
            bouncing
              ? "animate-pet-bounce"
              : pet.visualMood === "normal"
                ? "animate-pet-float"
                : "animate-pet-droop"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={pet.spriteUrl}
            alt={pet.name}
            draggable={false}
            className="h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(30,100,190,0.22)]"
          />
        </div>
      </div>

      {/* Pet Status & Co-Raising BottomSheet */}
      <BottomSheet
        open={sheetOpen}
        onClose={() => {
          setSheetOpen(false);
          setEditingName(false);
        }}
        title="我们的花宝"
      >
        <div className="space-y-5 pb-2">
          {/* Hero Card */}
          <div className="relative overflow-hidden rounded-2xl border border-sky-200/70 bg-gradient-to-b from-sky-50/90 via-surface to-surface p-4 dark:border-sky-500/20 dark:from-sky-950/35 dark:via-surface dark:to-surface">
            <div className="flex items-center gap-4">
              <div className="relative flex h-[104px] w-[104px] shrink-0 items-center justify-center rounded-2xl bg-sky-100/60 dark:bg-sky-900/25">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pet.spriteUrl}
                  alt={pet.name}
                  className={`h-[96px] w-[96px] object-contain drop-shadow-[0_6px_12px_rgba(30,100,190,0.22)] ${
                    pet.visualMood === "normal"
                      ? "animate-pet-float"
                      : "animate-pet-droop"
                  }`}
                />
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                {/* Name & rename */}
                {editingName ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={nameInput}
                      maxLength={12}
                      onChange={(e) => setNameInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveName();
                      }}
                      autoFocus
                      className="h-8 min-w-0 flex-1 rounded-lg border border-hairline bg-surface px-2.5 text-[14px] text-ink outline-none focus:border-accent"
                    />
                    <button
                      type="button"
                      onClick={handleSaveName}
                      disabled={savingName}
                      aria-label="保存名字"
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingName(false)}
                      aria-label="取消改名"
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-subtle text-muted"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-[18px] font-semibold text-ink">
                      {pet.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setNameInput(pet.name);
                        setEditingName(true);
                      }}
                      aria-label="修改花宝名字"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Stage + Mood + Dew */}
                <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium">
                  <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-sky-700 dark:text-sky-300">
                    Lv.{pet.stageInfo.stage} {pet.stageInfo.label}
                  </span>
                  <span className={`rounded-full px-2.5 py-0.5 ${moodMeta.badge}`}>
                    {moodMeta.label}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-subtle px-2.5 py-0.5 text-ink tabular-nums">
                    <Droplets className="h-3.5 w-3.5 text-sky-500" />
                    {pet.dew}
                  </span>
                </div>

                {/* EXP Bar */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[12px] text-muted tabular-nums">
                    <span>{pet.stageInfo.subtitle}</span>
                    <span>
                      {pet.stageInfo.nextExp === null
                        ? `成长值 ${pet.exp}（已盛放）`
                        : `${pet.exp} / ${pet.stageInfo.nextExp}`}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-subtle">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-400 to-blue-500 transition-[width] duration-300"
                      style={{ width: `${pet.stageInfo.progressPct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {pet.todayCounts.synergyActive && (
              <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-sky-500/10 px-3 py-1.5 text-[12px] font-medium text-sky-700 dark:text-sky-300">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span>今日双人默契已达成，照料与记录成长值 1.5 倍！</span>
              </div>
            )}
          </div>

          {/* Feedback banner */}
          {feedback && (
            <div
              className={`rounded-xl px-3.5 py-2 text-[13px] font-medium ${
                feedback.type === "ok"
                  ? "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                  : "bg-rose-500/12 text-rose-600 dark:text-rose-300"
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* 3 Core Stat Bars */}
          <div className="grid grid-cols-3 gap-2.5">
            <StatCard
              label="饱食度"
              value={pet.hunger}
              barColor={
                pet.hunger < 30
                  ? "bg-rose-500"
                  : pet.hunger < 55
                    ? "bg-amber-500"
                    : "bg-sky-500"
              }
            />
            <StatCard
              label="心情值"
              value={pet.mood}
              barColor={
                pet.mood < 30
                  ? "bg-rose-500"
                  : pet.mood < 55
                    ? "bg-amber-500"
                    : "bg-pink-400"
              }
            />
            <StatCard
              label="清洁度"
              value={pet.cleanliness}
              barColor={
                pet.cleanliness < 30
                  ? "bg-rose-500"
                  : pet.cleanliness < 55
                    ? "bg-amber-500"
                    : "bg-emerald-500"
              }
            />
          </div>

          {/* Care Actions */}
          <div className="space-y-2">
            {pet.isSick && (
              <button
                type="button"
                disabled={acting !== null || pet.dew < PET_DEW_COSTS.cure_lotus}
                onClick={() => handleInteract("cure_lotus")}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 px-4 py-2.5 text-[14px] font-medium text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50"
              >
                <Flower2 className="h-4 w-4" />
                <span>
                  {acting === "cure_lotus"
                    ? "正在恢复元气..."
                    : `喂冰雪雪莲治愈（消耗 ${PET_DEW_COSTS.cure_lotus} 露珠）`}
                </span>
              </button>
            )}

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={acting !== null || patLeft <= 0}
                onClick={() => handleInteract("pat")}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-hairline bg-surface px-2 py-2.5 text-ink transition hover:bg-subtle active:scale-[0.97] disabled:opacity-45"
              >
                <HandHeart className="h-4 w-4 text-pink-500" />
                <span className="text-[13px] font-medium">摸摸头</span>
                <span className="text-[11px] text-muted tabular-nums">
                  {patLeft > 0 ? `剩余 ${patLeft} 次` : "今日已满"}
                </span>
              </button>

              <button
                type="button"
                disabled={acting !== null || cleanLeft <= 0}
                onClick={() => handleInteract("clean")}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-hairline bg-surface px-2 py-2.5 text-ink transition hover:bg-subtle active:scale-[0.97] disabled:opacity-45"
              >
                <Sparkles className="h-4 w-4 text-emerald-500" />
                <span className="text-[13px] font-medium">泡泡浴</span>
                <span className="text-[11px] text-muted tabular-nums">
                  {cleanLeft > 0 ? `剩余 ${cleanLeft} 次` : "今日已满"}
                </span>
              </button>

              <button
                type="button"
                disabled={acting !== null || pet.dew < PET_DEW_COSTS.feed_dew}
                onClick={() => handleInteract("feed_dew")}
                className="flex flex-col items-center justify-center gap-1 rounded-xl border border-hairline bg-surface px-2 py-2.5 text-ink transition hover:bg-subtle active:scale-[0.97] disabled:opacity-45"
              >
                <Utensils className="h-4 w-4 text-sky-500" />
                <span className="text-[13px] font-medium">喂花蜜</span>
                <span className="text-[11px] text-muted tabular-nums">
                  {PET_DEW_COSTS.feed_dew} 露珠
                </span>
              </button>
            </div>
          </div>

          {/* 4-Stage Evolution Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-ink">成长图鉴</span>
              <span className="text-[12px] text-muted">
                上传食记自动喂食，记录日记/备忘/记账赚露珠
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {PET_STAGE_DEFS.map((def) => {
                const unlocked = pet.stageInfo.stage >= def.stage;
                const isCurrent = pet.stageInfo.stage === def.stage;
                return (
                  <div
                    key={def.stage}
                    className={`flex flex-col items-center rounded-xl border p-2 text-center ${
                      isCurrent
                        ? "border-sky-400 bg-sky-500/10"
                        : "border-hairline bg-subtle/50"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getPetSpriteUrl(def.stage, "normal")}
                      alt={def.label}
                      className={`h-12 w-12 object-contain ${
                        unlocked ? "" : "opacity-30 grayscale"
                      }`}
                    />
                    <span className="mt-1 text-[12px] font-medium text-ink">
                      {def.label}
                    </span>
                    <span className="text-[10px] text-muted tabular-nums">
                      {def.minExp === 0 ? "初始" : `${def.minExp} 成长`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Co-Raising Logs */}
          <div className="space-y-2">
            <div className="text-[13px] font-medium text-ink">共同照料日志</div>
            {logs.length === 0 ? (
              <div className="rounded-xl bg-subtle/60 px-3 py-4 text-center text-[13px] text-muted">
                还没有照料记录，先摸摸花宝或传一条食记吧~
              </div>
            ) : (
              <div className="max-h-[180px] space-y-1.5 overflow-y-auto pr-1">
                {logs.slice(0, 12).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-2 rounded-xl bg-subtle/60 px-3 py-2 text-[12px]"
                  >
                    <div className="min-w-0 flex-1 text-ink">
                      <span className="font-medium text-accent">
                        {resolveUserName(item.userId)}
                      </span>
                      <span className="mx-1 text-muted">·</span>
                      <span>{item.summary}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted tabular-nums">
                      {item.expDelta > 0 && (
                        <span className="text-sky-600 dark:text-sky-400">
                          +{item.expDelta}
                        </span>
                      )}
                      <span>{formatShortTime(item.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Hide / Peek Toggle */}
          <button
            type="button"
            onClick={toggleHide}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-hairline py-2.5 text-[13px] font-medium text-muted transition hover:bg-subtle hover:text-ink"
          >
            {hidden ? (
              <>
                <Eye className="h-4 w-4" />
                <span>把花宝叫出来</span>
              </>
            ) : (
              <>
                <EyeOff className="h-4 w-4" />
                <span>暂时让花宝靠边躲起来</span>
              </>
            )}
          </button>
        </div>
      </BottomSheet>
    </>
  );
}

function StatCard({
  label,
  value,
  barColor,
}: {
  label: string;
  value: number;
  barColor: string;
}) {
  return (
    <div className="rounded-xl border border-hairline bg-surface p-2.5">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-muted">{label}</span>
        <span className="font-semibold text-ink tabular-nums">{value}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-subtle">
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${barColor}`}
          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        />
      </div>
    </div>
  );
}
