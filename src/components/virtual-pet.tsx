"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckSquare,
  ChevronDown,
  Droplets,
  Eye,
  EyeOff,
  Flower2,
  HandHeart,
  NotebookPen,
  Pencil,
  Receipt,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  StickyNote,
  Utensils,
  X,
} from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import {
  PetSpriteCanvas,
  type PetExpression,
  type WingActivityMode,
} from "@/components/pet-sprite-canvas";
import { useStudioUser } from "@/components/studio-user-context";
import { readLocalCache, writeLocalCache } from "@/lib/local-cache";
import {
  getPetSpriteUrl,
  PET_DAILY_LIMITS,
  PET_DEW_COSTS,
  PET_STAGE_DEFS,
  pickPetSpeech,
  type PetLogItem,
  type PetMood,
  type PetPayload,
  type PetStageNum,
} from "@/lib/pet-shared";

const POS_STORAGE_KEY = "shiguang_pet_pos_v1";
const PET_SIZE = 78;
const EDGE_MARGIN = 8;
const TOP_SAFE = 68;
const BOTTOM_SAFE = 86;
const EDGE_HIDE_THRESHOLD = 26;
const RADIAL_RADIUS = 84;

type StoredPos = {
  side: "left" | "right";
  yRatio: number;
  hidden: boolean;
};

type PetSnapshot = {
  pet: PetPayload | null;
  logs: PetLogItem[];
};

type PetMotion =
  | "idle"
  | "bounce"
  | "hop"
  | "twirl"
  | "tilt"
  | "wiggle"
  | "flap_burst"
  | "doze"
  | "shiver";

type Particle = {
  id: number;
  text: string;
  dx: number;
  delayMs: number;
};

type RadialActionItem = {
  id: string;
  label: string;
  icon: typeof Utensils;
  primary?: boolean;
  href?: string;
  onSelect?: () => void;
  showAlertDot?: boolean;
};

const MOTION_DURATION_MS: Record<Exclude<PetMotion, "idle">, number> = {
  bounce: 560,
  hop: 960,
  twirl: 1020,
  tilt: 1500,
  wiggle: 900,
  flap_burst: 1300,
  doze: 2250,
  shiver: 720,
};

const MOTION_CLASS: Record<PetMotion, string> = {
  idle: "",
  bounce: "animate-pet-bounce",
  hop: "animate-pet-hop",
  twirl: "animate-pet-twirl",
  tilt: "animate-pet-tilt",
  wiggle: "animate-pet-wiggle",
  flap_burst: "animate-pet-flap-burst",
  doze: "animate-pet-doze",
  shiver: "animate-pet-shiver",
};

const DRAG_LINES = [
  "哇呀呀飞起来啦~",
  "轻一点拎我呀~",
  "要去新地方玩吗？",
  "呼呼~风好舒服！",
];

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
  const router = useRouter();
  const { user1Name, user2Name } = useStudioUser();
  const [pet, setPet] = useState<PetPayload | null>(null);
  const [logs, setLogs] = useState<PetLogItem[]>([]);
  const [radialOpen, setRadialOpen] = useState(false);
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
  const [dragTilt, setDragTilt] = useState(0);
  const [edgeHideTarget, setEdgeHideTarget] = useState<"left" | "right" | null>(
    null,
  );
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    lastX: number;
    moved: boolean;
  } | null>(null);

  // Visual feedback & mini-action state
  const [speech, setSpeech] = useState<string | null>(null);
  const [motion, setMotion] = useState<PetMotion>("idle");
  const [sheetMotion, setSheetMotion] = useState<PetMotion>("idle");
  const [particles, setParticles] = useState<Particle[]>([]);
  const speechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const motionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sheetMotionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const particleSeqRef = useRef(0);

  // Interaction & rename state
  const [acting, setActing] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [savingName, setSavingName] = useState(false);

  // Collapsible sections & developer preview state (client-only, zero DB mutation)
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [devStage, setDevStage] = useState<PetStageNum | null>(null);
  const [devMood, setDevMood] = useState<PetMood | null>(null);
  const [devExprOverride, setDevExprOverride] = useState<PetExpression | null>(
    null,
  );
  const devExprTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showSpeech = useCallback((text: string, durationMs = 4200) => {
    setSpeech(text);
    if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
    speechTimerRef.current = setTimeout(() => {
      setSpeech(null);
    }, durationMs);
  }, []);

  const emitParticles = useCallback((emojis: string[]) => {
    const batch: Particle[] = emojis.map((text, idx) => {
      particleSeqRef.current += 1;
      const spread =
        emojis.length === 1
          ? 0
          : (idx - (emojis.length - 1) / 2) * 16 + (Math.random() * 6 - 3);
      return {
        id: particleSeqRef.current,
        text,
        dx: Math.round(spread),
        delayMs: idx * 90,
      };
    });
    setParticles((prev) => [...prev.slice(-6), ...batch]);
    setTimeout(() => {
      const ids = new Set(batch.map((p) => p.id));
      setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 1350);
  }, []);

  const playMotion = useCallback(
    (next: Exclude<PetMotion, "idle">, emojis?: string[]) => {
      setMotion("idle");
      requestAnimationFrame(() => {
        setMotion(next);
      });
      if (emojis && emojis.length > 0) {
        emitParticles(emojis);
      }
      if (motionTimerRef.current) clearTimeout(motionTimerRef.current);
      motionTimerRef.current = setTimeout(() => {
        setMotion("idle");
      }, MOTION_DURATION_MS[next]);
    },
    [emitParticles],
  );

  const playSheetMotion = useCallback((next: Exclude<PetMotion, "idle">) => {
    setSheetMotion("idle");
    requestAnimationFrame(() => {
      setSheetMotion(next);
    });
    if (sheetMotionTimerRef.current) clearTimeout(sheetMotionTimerRef.current);
    sheetMotionTimerRef.current = setTimeout(() => {
      setSheetMotion("idle");
    }, MOTION_DURATION_MS[next]);
  }, []);

  const triggerDevExpr = useCallback(
    (expr: PetExpression, durationMs = 1350) => {
      setDevExprOverride(expr);
      if (devExprTimerRef.current) clearTimeout(devExprTimerRef.current);
      devExprTimerRef.current = setTimeout(() => {
        setDevExprOverride(null);
      }, durationMs);
    },
    [],
  );

  const triggerDevAction = useCallback(
    (
      next: Exclude<PetMotion, "idle">,
      emojis?: string[],
      exprOverride?: PetExpression,
    ) => {
      if (exprOverride) {
        triggerDevExpr(exprOverride, MOTION_DURATION_MS[next] + 400);
      } else {
        if (devExprTimerRef.current) clearTimeout(devExprTimerRef.current);
        setDevExprOverride(null);
      }
      playMotion(next, emojis);
      playSheetMotion(next);
    },
    [playMotion, playSheetMotion, triggerDevExpr],
  );

  const computeSnappedCoords = useCallback(
    (targetSide: "left" | "right", yRatio: number, isHidden: boolean) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const y = clampY(yRatio * vh, vh);
      const x = isHidden
        ? targetSide === "left"
          ? -PET_SIZE + 38
          : vw - 38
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
      const yRatio = Math.max(0.08, Math.min(0.88, y / vh));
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
    let initial: StoredPos = { side: "right", yRatio: 0.72, hidden: false };
    try {
      const raw = window.localStorage.getItem(POS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredPos>;
        initial = {
          side: parsed.side === "left" ? "left" : "right",
          yRatio:
            typeof parsed.yRatio === "number" && Number.isFinite(parsed.yRatio)
              ? parsed.yRatio
              : 0.72,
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

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchPet();
      }
    };
    const handleCustomRefresh = () => {
      fetchPet();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pet:refresh", handleCustomRefresh);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pet:refresh", handleCustomRefresh);
      if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
      if (motionTimerRef.current) clearTimeout(motionTimerRef.current);
      if (sheetMotionTimerRef.current)
        clearTimeout(sheetMotionTimerRef.current);
      if (devExprTimerRef.current) clearTimeout(devExprTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep coords synced when resize happens with latest side/hidden
  useEffect(() => {
    if (!mounted) return;
    const onResize = () => {
      setRadialOpen(false);
      setCoords((prev) => {
        const vh = Math.max(window.innerHeight, 1);
        return computeSnappedCoords(side, prev.y / vh, hidden);
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [mounted, side, hidden, computeSnappedCoords]);

  // Close radial menu on Escape key
  useEffect(() => {
    if (!radialOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setRadialOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [radialOpen]);

  // Idle random mini-action loop (every 4.8s - 8.8s)
  useEffect(() => {
    if (!mounted || !pet || hidden || isDragging || sheetOpen || radialOpen)
      return;

    const activeMood = devMood ?? pet.visualMood;
    let timer: ReturnType<typeof setTimeout>;
    const scheduleNext = () => {
      const waitMs = 4800 + Math.random() * 4000;
      timer = setTimeout(() => {
        if (document.visibilityState === "visible") {
          if (activeMood === "sick") {
            playMotion("shiver", ["💫"]);
          } else if (activeMood === "hungry") {
            if (Math.random() < 0.6) {
              playMotion("shiver", ["🍽️"]);
            } else {
              playMotion("doze", ["💧"]);
            }
          } else {
            const roll = Math.random();
            if (roll < 0.22) {
              playMotion("flap_burst", ["✨", "🌟"]);
            } else if (roll < 0.42) {
              playMotion("hop", ["♪"]);
            } else if (roll < 0.58) {
              playMotion("twirl", ["✨", "💙"]);
            } else if (roll < 0.75) {
              playMotion("tilt", ["💙"]);
            } else if (roll < 0.89) {
              playMotion("wiggle", ["💕"]);
            } else {
              playMotion("doze", ["zZz"]);
            }
          }
        }
        scheduleNext();
      }, waitMs);
    };

    scheduleNext();
    return () => clearTimeout(timer);
  }, [
    mounted,
    pet,
    devMood,
    hidden,
    isDragging,
    sheetOpen,
    radialOpen,
    playMotion,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: coords.x,
      origY: coords.y,
      lastX: e.clientX,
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
      setRadialOpen(false);
      setIsDragging(true);
      setMotion("idle");
      if (Math.random() < 0.45) {
        showSpeech(
          DRAG_LINES[Math.floor(Math.random() * DRAG_LINES.length)],
          2200,
        );
      } else {
        setSpeech(null);
      }
    }
    if (d.moved) {
      const vx = e.clientX - d.lastX;
      d.lastX = e.clientX;
      const nextTilt = Math.max(-22, Math.min(22, -vx * 1.35));
      setDragTilt((prev) => prev * 0.55 + nextTilt * 0.45);

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const nx = Math.max(-36, Math.min(vw - PET_SIZE + 36, d.origX + dx));
      const ny = clampY(d.origY + dy, vh);
      setCoords({ x: nx, y: ny });

      if (e.clientX <= EDGE_HIDE_THRESHOLD || nx <= -10) {
        setEdgeHideTarget("left");
      } else if (
        e.clientX >= vw - EDGE_HIDE_THRESHOLD ||
        nx >= vw - PET_SIZE + 10
      ) {
        setEdgeHideTarget("right");
      } else {
        setEdgeHideTarget(null);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    setDragTilt(0);
    const hideZone = edgeHideTarget;
    setEdgeHideTarget(null);

    if (!d.moved) {
      setIsDragging(false);
      if (hidden) {
        const vh = Math.max(window.innerHeight, 1);
        const nextCoords = computeSnappedCoords(side, coords.y / vh, false);
        setHidden(false);
        setCoords(nextCoords);
        savePos(side, nextCoords.y, false);
        playMotion("hop", ["✨", "💙"]);
        if (pet) {
          const effectiveMood = devMood ?? pet.visualMood;
          const effectiveStage = devStage ?? pet.stageInfo.stage;
          showSpeech(
            pickPetSpeech(
              effectiveMood,
              effectiveStage,
              effectiveMood === "hungry" ? 20 : pet.hunger,
              pet.cleanliness,
            ),
          );
        }
        return;
      }

      setRadialOpen((prev) => {
        const next = !prev;
        if (next) {
          setSpeech(null);
          playMotion("bounce", ["✨"]);
        }
        return next;
      });
      return;
    }

    setIsDragging(false);
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const snappedY = clampY(coords.y, vh);

    if (hideZone) {
      const tuckedX = hideZone === "left" ? -PET_SIZE + 38 : vw - 38;
      setSide(hideZone);
      setHidden(true);
      setRadialOpen(false);
      setSpeech(null);
      setCoords({ x: tuckedX, y: snappedY });
      savePos(hideZone, snappedY, true);
      emitParticles(["👀"]);
      return;
    }

    const centerX = coords.x + PET_SIZE / 2;
    const nextSide: "left" | "right" = centerX < vw / 2 ? "left" : "right";
    const snappedX =
      nextSide === "left" ? EDGE_MARGIN : vw - PET_SIZE - EDGE_MARGIN;
    setSide(nextSide);
    setHidden(false);
    setCoords({ x: snappedX, y: snappedY });
    savePos(nextSide, snappedY, false);
    playMotion("bounce", ["✨"]);
    if (pet) {
      const effectiveMood = devMood ?? pet.visualMood;
      const effectiveStage = devStage ?? pet.stageInfo.stage;
      showSpeech(
        pickPetSpeech(
          effectiveMood,
          effectiveStage,
          effectiveMood === "hungry" ? 20 : pet.hunger,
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
    setRadialOpen(false);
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
        if (action === "pat") {
          playMotion("wiggle", ["💙", "💕", "✨"]);
          playSheetMotion("wiggle");
        } else if (action === "clean") {
          playMotion("twirl", ["🫧", "🫧", "✨", "🫧"]);
          playSheetMotion("twirl");
        } else if (action === "feed_dew") {
          playMotion("hop", ["🍯", "✨", "💙"]);
          playSheetMotion("hop");
        } else {
          playMotion("flap_burst", ["🪷", "✨", "🌟"]);
          playSheetMotion("flap_burst");
        }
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

  // Effective display values (dev preview overrides real state client-side only)
  const displayStage: PetStageNum = devStage ?? pet.stageInfo.stage;
  const displayMood: PetMood = devMood ?? pet.visualMood;
  const displaySpriteUrl = getPetSpriteUrl(displayStage, displayMood);
  const displayStageDef =
    PET_STAGE_DEFS.find((d) => d.stage === displayStage) ?? pet.stageInfo;
  const isLocalDev =
    process.env.NODE_ENV === "development" ||
    (typeof window !== "undefined" &&
      (window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1" ||
        window.location.hostname.startsWith("192.168.") ||
        window.location.hostname.startsWith("10.")));
  const isPreviewing = isLocalDev && (devStage !== null || devMood !== null);

  const moodMeta =
    displayMood === "sick"
      ? {
          label: "有点虚弱",
          textClass: "text-warn",
          hasAlert: true,
        }
      : displayMood === "hungry"
        ? {
            label:
              devMood === "hungry" || pet.hunger < 40
                ? "肚子饿啦"
                : "想被照顾",
            textClass: "text-warn",
            hasAlert: true,
          }
        : {
            label: "元气满满",
            textClass: "text-muted",
            hasAlert: false,
          };

  const resolveWingMode = (
    activeMotion: PetMotion,
    dragging: boolean,
  ): WingActivityMode => {
    if (dragging) return "frantic";
    if (
      activeMotion === "flap_burst" ||
      activeMotion === "hop" ||
      activeMotion === "twirl" ||
      activeMotion === "wiggle" ||
      activeMotion === "bounce"
    ) {
      return "excited";
    }
    if (displayMood === "sick") return "sick";
    if (displayMood === "hungry" || activeMotion === "doze") return "tired";
    return "idle";
  };

  const resolveExpression = (
    activeMotion: PetMotion,
    dragging: boolean,
  ): PetExpression => {
    if (devExprOverride) return devExprOverride;
    if (dragging) return "surprised";
    if (activeMotion === "doze") return "sleep";
    if (activeMotion === "wiggle") return "squint";
    if (
      activeMotion === "hop" ||
      activeMotion === "twirl" ||
      activeMotion === "flap_burst" ||
      activeMotion === "bounce"
    ) {
      return "happy";
    }
    if (activeMotion === "shiver") return "dizzy";
    return "default";
  };

  const floatingWingMode = resolveWingMode(motion, isDragging);
  const sheetWingMode = resolveWingMode(sheetMotion, false);
  const floatingExpression = resolveExpression(motion, isDragging);
  const sheetExpression = resolveExpression(sheetMotion, false);

  const activeBodyClass = hidden
    ? side === "left"
      ? "animate-pet-peek-left"
      : "animate-pet-peek-right"
    : motion !== "idle"
      ? MOTION_CLASS[motion]
      : isDragging
        ? ""
        : displayMood === "normal"
          ? "animate-pet-float"
          : "animate-pet-droop";

  const sheetBodyClass =
    sheetMotion !== "idle"
      ? MOTION_CLASS[sheetMotion]
      : displayMood === "normal"
        ? "animate-pet-float"
        : "animate-pet-droop";

  // 6 circular radial buttons using the app's unified monochrome + single accent palette
  const radialItems: RadialActionItem[] = [
    {
      id: "pet-panel",
      label: "花宝",
      icon: Sparkles,
      primary: true,
      showAlertDot: moodMeta.hasAlert,
      onSelect: () => {
        setRadialOpen(false);
        setFeedback(null);
        setSheetOpen(true);
        fetchPet();
      },
    },
    {
      id: "meal",
      label: "写食记",
      icon: Utensils,
      href: "/studio/weight?tab=meals&action=new-meal",
    },
    {
      id: "memo",
      label: "记备忘",
      icon: StickyNote,
      href: "/studio/memos?action=new",
    },
    {
      id: "expense",
      label: "记一笔",
      icon: Receipt,
      href: "/studio/renovation?tab=budget&action=new",
    },
    {
      id: "diary",
      label: "日记",
      icon: NotebookPen,
      href: "/studio/renovation?action=new-diary",
    },
    {
      id: "todo",
      label: "待办",
      icon: CheckSquare,
      href: "/studio/year?action=today",
    },
  ];

  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const openShiftX = radialOpen ? (side === "right" ? -14 : 14) : 0;
  const petRenderX = coords.x + openShiftX;
  const petCenterY = coords.y + PET_SIZE / 2;

  const computeRadialOffset = (index: number, total: number) => {
    let startDeg: number;
    let endDeg: number;
    const nearTop = petCenterY < 165;
    const nearBottom = petCenterY > vh - 185;

    if (side === "right") {
      if (nearTop) {
        startDeg = 220;
        endDeg = 82;
      } else if (nearBottom) {
        startDeg = 276;
        endDeg = 138;
      } else {
        startDeg = 258;
        endDeg = 102;
      }
    } else {
      if (nearTop) {
        startDeg = -40;
        endDeg = 98;
      } else if (nearBottom) {
        startDeg = -96;
        endDeg = 42;
      } else {
        startDeg = -78;
        endDeg = 78;
      }
    }

    const step = total > 1 ? (endDeg - startDeg) / (total - 1) : 0;
    const deg = startDeg + step * index;
    const rad = (deg * Math.PI) / 180;
    return {
      dx: Math.round(Math.cos(rad) * RADIAL_RADIUS),
      dy: Math.round(Math.sin(rad) * RADIAL_RADIUS),
    };
  };

  return (
    <>
      {/* Restrained edge-hide drop zone while dragging */}
      {isDragging && (
        <>
          <div
            aria-hidden="true"
            className={`pointer-events-none fixed inset-y-16 left-0 z-30 flex items-center justify-center rounded-r-xl border-y border-r transition-[width,background-color,border-color,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              edgeHideTarget === "left"
                ? "w-9 border-accent/40 bg-accent-soft/90 opacity-100 backdrop-blur-sm"
                : "w-5 border-hairline/70 bg-subtle/40 opacity-50"
            }`}
          >
            {edgeHideTarget === "left" && (
              <span className="[writing-mode:vertical-rl] text-[12px] font-medium tracking-widest text-accent">
                松手隐藏
              </span>
            )}
          </div>
          <div
            aria-hidden="true"
            className={`pointer-events-none fixed inset-y-16 right-0 z-30 flex items-center justify-center rounded-l-xl border-y border-l transition-[width,background-color,border-color,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              edgeHideTarget === "right"
                ? "w-9 border-accent/40 bg-accent-soft/90 opacity-100 backdrop-blur-sm"
                : "w-5 border-hairline/70 bg-subtle/40 opacity-50"
            }`}
          >
            {edgeHideTarget === "right" && (
              <span className="[writing-mode:vertical-rl] text-[12px] font-medium tracking-widest text-accent">
                松手隐藏
              </span>
            )}
          </div>
        </>
      )}

      {/* Subtle backdrop to dismiss radial menu */}
      {radialOpen && (
        <div
          aria-hidden="true"
          onClick={() => setRadialOpen(false)}
          className="fixed inset-0 z-30 bg-black/12 backdrop-blur-[1px] transition-opacity duration-200 dark:bg-black/28"
        />
      )}

      {/* Draggable floating 2D pet + Radial Circular Menu */}
      <div
        style={{
          transform: `translate3d(${petRenderX}px, ${coords.y}px, 0)`,
          width: PET_SIZE,
          height: PET_SIZE,
        }}
        className={`fixed top-0 left-0 z-40 ${
          isDragging
            ? ""
            : "transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        }`}
      >
        {/* Radial circular buttons fanning around the pet */}
        {!hidden && !isDragging && (
          <div
            className={`pointer-events-none absolute top-1/2 left-1/2 ${
              radialOpen ? "z-30" : "z-10"
            }`}
          >
            {radialItems.map((item, idx) => {
              const Icon = item.icon;
              const { dx, dy } = computeRadialOffset(idx, radialItems.length);
              return (
                <button
                  key={item.id}
                  type="button"
                  tabIndex={radialOpen ? 0 : -1}
                  aria-hidden={!radialOpen}
                  aria-label={item.label}
                  title={item.label}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (item.onSelect) {
                      item.onSelect();
                    } else if (item.href) {
                      setRadialOpen(false);
                      router.push(item.href);
                    }
                  }}
                  style={{
                    transform: radialOpen
                      ? `translate(-50%, -50%) translate3d(${dx}px, ${dy}px, 0) scale(1)`
                      : "translate(-50%, -50%) translate3d(0px, 0px, 0) scale(0.25)",
                    opacity: radialOpen ? 1 : 0,
                    transitionDelay: radialOpen
                      ? `${idx * 24}ms`
                      : `${(radialItems.length - 1 - idx) * 14}ms`,
                  }}
                  className={`group absolute top-0 left-0 flex h-11 w-11 items-center justify-center rounded-full border shadow-sm transition-[transform,opacity,background-color,color] duration-220 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-92 ${
                    item.primary
                      ? "border-accent bg-accent text-white"
                      : "border-hairline bg-surface/95 text-ink backdrop-blur-md hover:bg-subtle hover:text-accent"
                  } ${
                    radialOpen
                      ? "pointer-events-auto"
                      : "pointer-events-none"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.85} />
                  {item.showAlertDot && (
                    <span className="absolute top-0 right-0 h-2.5 w-2.5 rounded-full bg-warn ring-2 ring-surface" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Interactive Pet Hit Area */}
        <div
          role="button"
          tabIndex={0}
          aria-label={`${pet.name}，点击展开快捷操作，拖动可移动或贴边隐藏`}
          aria-expanded={radialOpen}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setRadialOpen((prev) => !prev);
            }
          }}
          style={{
            transform: `scale(${
              edgeHideTarget ? 0.88 : isDragging ? 1.07 : radialOpen ? 1.05 : 1
            })`,
          }}
          className={`relative z-20 h-full w-full touch-none select-none cursor-grab transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:cursor-grabbing ${
            hidden || edgeHideTarget ? "opacity-80" : "opacity-100"
          }`}
        >
          {/* Speech bubble — unified hairline border and clean surface */}
          {speech && !hidden && !radialOpen && (
            <div
              className={`pointer-events-none absolute -top-2 w-max max-w-[196px] -translate-y-full rounded-xl border border-hairline bg-surface/95 px-3 py-1.5 text-[13px] leading-snug text-ink shadow-sm backdrop-blur-md ${
                side === "right" ? "right-0" : "left-0"
              }`}
            >
              {speech}
            </div>
          )}

          {/* Multi-particle burst */}
          {particles.map((p) => (
            <span
              key={p.id}
              aria-hidden="true"
              style={
                {
                  "--px": `${p.dx}px`,
                  animationDelay: `${p.delayMs}ms`,
                } as React.CSSProperties
              }
              className="animate-pet-particle pointer-events-none absolute top-0 left-1/2 z-20 text-[16px]"
            >
              {p.text}
            </span>
          ))}

          {/* Restrained attention dot */}
          {moodMeta.hasAlert && !hidden && !radialOpen && (
            <span
              aria-hidden="true"
              className="absolute top-1 right-1 z-10 h-2.5 w-2.5 rounded-full bg-warn ring-2 ring-surface"
            />
          )}

          {/* Physics tilt wrapper + mini-action wrapper + live wing-flap canvas */}
          <div
            style={{
              transform: `rotate(${dragTilt.toFixed(1)}deg)`,
              transition: isDragging
                ? "transform 80ms linear"
                : "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
            className="h-full w-full"
          >
            <div className={`h-full w-full ${activeBodyClass}`}>
              <PetSpriteCanvas
                src={displaySpriteUrl}
                alt={pet.name}
                stage={displayStage}
                mood={displayMood}
                wingMode={floatingWingMode}
                expression={floatingExpression}
                size={PET_SIZE}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Pet Status & Co-Raising BottomSheet — unified with Studio surface & hairline tokens */}
      <BottomSheet
        open={sheetOpen}
        onClose={() => {
          setSheetOpen(false);
          setEditingName(false);
        }}
        title="我们的花宝"
      >
        <div className="space-y-5 pb-2">
          {/* Header summary block */}
          <div className="flex items-center gap-4 border-b border-hairline pb-4">
            <button
              type="button"
              aria-label="戳一戳花宝"
              onClick={() => {
                const pool: Array<Exclude<PetMotion, "idle">> = [
                  "wiggle",
                  "hop",
                  "twirl",
                  "tilt",
                  "flap_burst",
                ];
                playSheetMotion(pool[Math.floor(Math.random() * pool.length)]);
              }}
              className="relative flex h-[104px] w-[104px] shrink-0 items-center justify-center rounded-xl bg-subtle/70 transition-transform duration-150 active:scale-95"
            >
              <div className={sheetBodyClass}>
                <PetSpriteCanvas
                  src={displaySpriteUrl}
                  alt={pet.name}
                  stage={displayStage}
                  mood={displayMood}
                  wingMode={sheetWingMode}
                  expression={sheetExpression}
                  size={92}
                />
              </div>
            </button>

            <div className="min-w-0 flex-1 space-y-2">
              {/* Name & inline rename */}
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
                    className="h-8 min-w-0 flex-1 rounded-lg border border-hairline bg-surface px-2.5 text-[15px] text-ink outline-none focus:border-accent"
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
                <div className="flex items-center gap-1.5">
                  <h3 className="truncate text-[18px] font-semibold tracking-[-0.02em] text-ink">
                    {pet.name}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setNameInput(pet.name);
                      setEditingName(true);
                    }}
                    aria-label="修改花宝名字"
                    className="flex h-7 w-7 items-center justify-center rounded-md text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {/* Plain typographic metadata line (no colorful badge clutter) */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] tabular-nums">
                <span className="font-medium text-accent">
                  Lv.{displayStage} {displayStageDef.label}
                </span>
                <span className="text-hairline">/</span>
                <span className={moodMeta.textClass}>{moodMeta.label}</span>
                <span className="text-hairline">/</span>
                <span className="inline-flex items-center gap-1 text-ink">
                  <Droplets className="h-3.5 w-3.5 text-accent" />
                  {pet.dew} 露珠
                </span>
                {isPreviewing && (
                  <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                    预览中
                  </span>
                )}
              </div>

              {/* EXP Progress */}
              <div className="space-y-1.5 pt-0.5">
                <div className="flex items-center justify-between text-[13px] text-muted tabular-nums">
                  <span className="truncate">{pet.stageInfo.subtitle}</span>
                  <span className="shrink-0 pl-2">
                    {pet.stageInfo.nextExp === null
                      ? `成长值 ${pet.exp}`
                      : `${pet.exp} / ${pet.stageInfo.nextExp}`}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-subtle">
                  <div
                    className="h-full rounded-full bg-accent transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ width: `${pet.stageInfo.progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {pet.todayCounts.synergyActive && (
            <div className="flex items-center gap-2 rounded-lg bg-accent-soft px-3 py-2 text-[13px] font-medium text-accent">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>今日双人默契已达成，照料与记录成长值 1.5 倍</span>
            </div>
          )}

          {/* Feedback message */}
          {feedback && (
            <div
              className={`rounded-lg px-3.5 py-2 text-[13px] font-medium ${
                feedback.type === "ok"
                  ? "bg-accent-soft text-accent"
                  : "bg-subtle text-warn"
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* 3 Core Stat Bars — calm surface tint, unified accent/warn */}
          <div className="grid grid-cols-3 gap-2.5">
            <StatCell label="饱食度" value={pet.hunger} />
            <StatCell label="心情值" value={pet.mood} />
            <StatCell label="清洁度" value={pet.cleanliness} />
          </div>

          {/* Care Actions */}
          <div className="space-y-2.5">
            {pet.isSick && (
              <button
                type="button"
                disabled={acting !== null || pet.dew < PET_DEW_COSTS.cure_lotus}
                onClick={() => handleInteract("cure_lotus")}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-[15px] font-medium text-white transition-[transform,opacity] duration-150 active:scale-[0.98] disabled:opacity-45"
              >
                <Flower2 className="h-4 w-4" />
                <span>
                  {acting === "cure_lotus"
                    ? "正在恢复元气..."
                    : `喂冰雪雪莲治愈（${PET_DEW_COSTS.cure_lotus} 露珠）`}
                </span>
              </button>
            )}

            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={acting !== null || patLeft <= 0}
                onClick={() => handleInteract("pat")}
                className="flex flex-col items-center justify-center gap-1 rounded-lg border border-hairline bg-surface px-2 py-2.5 text-ink transition-[background-color,transform] duration-150 hover:bg-subtle active:scale-[0.97] disabled:opacity-45"
              >
                <HandHeart className="h-4 w-4 text-ink" strokeWidth={1.8} />
                <span className="text-[13px] font-medium">摸摸头</span>
                <span className="text-[12px] text-muted tabular-nums">
                  {patLeft > 0 ? `剩余 ${patLeft} 次` : "今日已满"}
                </span>
              </button>

              <button
                type="button"
                disabled={acting !== null || cleanLeft <= 0}
                onClick={() => handleInteract("clean")}
                className="flex flex-col items-center justify-center gap-1 rounded-lg border border-hairline bg-surface px-2 py-2.5 text-ink transition-[background-color,transform] duration-150 hover:bg-subtle active:scale-[0.97] disabled:opacity-45"
              >
                <Sparkles className="h-4 w-4 text-ink" strokeWidth={1.8} />
                <span className="text-[13px] font-medium">泡泡浴</span>
                <span className="text-[12px] text-muted tabular-nums">
                  {cleanLeft > 0 ? `剩余 ${cleanLeft} 次` : "今日已满"}
                </span>
              </button>

              <button
                type="button"
                disabled={acting !== null || pet.dew < PET_DEW_COSTS.feed_dew}
                onClick={() => handleInteract("feed_dew")}
                className="flex flex-col items-center justify-center gap-1 rounded-lg border border-hairline bg-surface px-2 py-2.5 text-ink transition-[background-color,transform] duration-150 hover:bg-subtle active:scale-[0.97] disabled:opacity-45"
              >
                <Utensils className="h-4 w-4 text-ink" strokeWidth={1.8} />
                <span className="text-[13px] font-medium">喂花蜜</span>
                <span className="text-[12px] text-muted tabular-nums">
                  {PET_DEW_COSTS.feed_dew} 露珠
                </span>
              </button>
            </div>
          </div>

          {/* 4-Stage Evolution Preview (collapsed by default) */}
          <div className="border-t border-hairline pt-3">
            <button
              type="button"
              onClick={() => setAtlasOpen((prev) => !prev)}
              aria-expanded={atlasOpen}
              className="flex w-full items-center justify-between rounded-lg py-1.5 text-left transition-colors duration-150 hover:text-accent"
            >
              <div className="flex items-baseline gap-2">
                <span className="text-[15px] font-medium text-ink">
                  成长图鉴
                </span>
                <span className="text-[12px] text-muted tabular-nums">
                  已解锁 {displayStage} / 4
                </span>
              </div>
              <ChevronDown
                className={`h-4 w-4 text-muted transition-transform duration-200 ${atlasOpen ? "rotate-180" : ""}`}
              />
            </button>

            {atlasOpen && (
              <div className="mt-2.5 space-y-2">
                <div className="text-[12px] text-muted">
                  上传食记自动喂食，记录赚露珠
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {PET_STAGE_DEFS.map((def) => {
                    const unlocked = displayStage >= def.stage;
                    const isCurrent = displayStage === def.stage;
                    return (
                      <div
                        key={def.stage}
                        className={`flex flex-col items-center rounded-lg border p-2 text-center ${
                          isCurrent
                            ? "border-accent bg-accent-soft/55"
                            : "border-hairline bg-surface"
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
                        <span className="mt-1 text-[13px] font-medium text-ink">
                          {def.label}
                        </span>
                        <span className="text-[12px] text-muted tabular-nums">
                          {def.minExp === 0 ? "初始" : `${def.minExp}`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Co-Raising Logs */}
          <div className="space-y-2 border-t border-hairline pt-4">
            <div className="text-[15px] font-medium text-ink">共同照料日志</div>
            {logs.length === 0 ? (
              <div className="rounded-lg bg-subtle/60 px-3 py-4 text-center text-[13px] text-muted">
                还没有照料记录，先摸摸花宝或传一条食记吧
              </div>
            ) : (
              <div className="max-h-[180px] divide-y divide-hairline overflow-y-auto">
                {logs.slice(0, 12).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-2 py-2 text-[13px]"
                  >
                    <div className="min-w-0 flex-1 text-ink">
                      <span className="font-medium text-ink">
                        {resolveUserName(item.userId)}
                      </span>
                      <span className="mx-1.5 text-muted">·</span>
                      <span className="text-muted">{item.summary}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 text-[12px] text-muted tabular-nums">
                      {item.expDelta > 0 && (
                        <span className="font-medium text-accent">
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
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-hairline py-2.5 text-[13px] font-medium text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink"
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

          {/* Collapsible Developer Preview Menu (local dev only, hidden on Vercel prod) */}
          {isLocalDev && (
          <div className="border-t border-hairline pt-3">
            <button
              type="button"
              onClick={() => setDevOpen((prev) => !prev)}
              aria-expanded={devOpen}
              className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-[13px] font-medium text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink"
            >
              <span className="inline-flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>开发调试</span>
                {isPreviewing && (
                  <span className="rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                    预览中
                  </span>
                )}
              </span>
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${devOpen ? "rotate-180" : ""}`}
              />
            </button>

            {devOpen && (
              <div className="mt-2 space-y-3.5 rounded-lg border border-hairline bg-subtle/45 p-3">
                {/* Stage selector */}
                <div className="space-y-1.5">
                  <div className="text-[12px] font-medium text-muted">
                    成长阶段（仅本地预览）
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDevStage(null)}
                      className={`rounded-md border px-1.5 py-1.5 text-[12px] font-medium transition-colors duration-150 ${
                        devStage === null
                          ? "border-accent bg-accent text-white"
                          : "border-hairline bg-surface text-ink hover:bg-subtle"
                      }`}
                    >
                      真实
                    </button>
                    {PET_STAGE_DEFS.map((def) => (
                      <button
                        key={def.stage}
                        type="button"
                        onClick={() => setDevStage(def.stage)}
                        className={`rounded-md border px-1.5 py-1.5 text-[12px] font-medium tabular-nums transition-colors duration-150 ${
                          devStage === def.stage
                            ? "border-accent bg-accent text-white"
                            : "border-hairline bg-surface text-ink hover:bg-subtle"
                        }`}
                      >
                        Lv.{def.stage}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mood selector */}
                <div className="space-y-1.5">
                  <div className="text-[12px] font-medium text-muted">
                    情绪状态
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { value: null, label: "真实" },
                        { value: "normal", label: "元气" },
                        { value: "hungry", label: "饥饿" },
                        { value: "sick", label: "虚弱" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setDevMood(opt.value)}
                        className={`rounded-md border px-2 py-1.5 text-[12px] font-medium transition-colors duration-150 ${
                          devMood === opt.value
                            ? "border-accent bg-accent text-white"
                            : "border-hairline bg-surface text-ink hover:bg-subtle"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Actions & Facial Expressions */}
                <div className="space-y-1.5">
                  <div className="text-[12px] font-medium text-muted">
                    动作与表情
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        triggerDevAction("flap_burst", ["✨", "🌟"])
                      }
                      className="rounded-md border border-hairline bg-surface px-2 py-1.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-subtle active:scale-97"
                    >
                      振翅 · 开心
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDevAction("hop", ["♪"])}
                      className="rounded-md border border-hairline bg-surface px-2 py-1.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-subtle active:scale-97"
                    >
                      连跳 · 开心
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDevAction("twirl", ["✨", "💙"])}
                      className="rounded-md border border-hairline bg-surface px-2 py-1.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-subtle active:scale-97"
                    >
                      转圈 · 开心
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDevAction("tilt", ["💙"])}
                      className="rounded-md border border-hairline bg-surface px-2 py-1.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-subtle active:scale-97"
                    >
                      歪头 · 默认
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDevAction("wiggle", ["💕"])}
                      className="rounded-md border border-hairline bg-surface px-2 py-1.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-subtle active:scale-97"
                    >
                      撒娇 · 眯眼
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDevAction("doze", ["zZz"])}
                      className="rounded-md border border-hairline bg-surface px-2 py-1.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-subtle active:scale-97"
                    >
                      打盹 · 闭眼
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDevAction("shiver", ["💫"])}
                      className="rounded-md border border-hairline bg-surface px-2 py-1.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-subtle active:scale-97"
                    >
                      发抖 · 眩晕
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDevExpr("blink", 600)}
                      className="rounded-md border border-hairline bg-surface px-2 py-1.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-subtle active:scale-97"
                    >
                      眨眼测试
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerDevAction("bounce", ["❗"], "surprised")
                      }
                      className="rounded-md border border-hairline bg-surface px-2 py-1.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-subtle active:scale-97"
                    >
                      惊讶 · 瞪眼
                    </button>
                  </div>
                </div>

                {/* Mode shortcuts */}
                <div className="space-y-1.5">
                  <div className="text-[12px] font-medium text-muted">
                    显示模式
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={toggleHide}
                      className="rounded-md border border-hairline bg-surface px-2.5 py-1.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-subtle active:scale-97"
                    >
                      {hidden ? "恢复展开显示" : "切换贴边探头"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSheetOpen(false);
                        if (hidden) {
                          const vh = Math.max(window.innerHeight, 1);
                          const nextCoords = computeSnappedCoords(
                            side,
                            coords.y / vh,
                            false,
                          );
                          setHidden(false);
                          setCoords(nextCoords);
                          savePos(side, nextCoords.y, false);
                        }
                        setRadialOpen(true);
                      }}
                      className="rounded-md border border-hairline bg-surface px-2.5 py-1.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-subtle active:scale-97"
                    >
                      展开环形菜单
                    </button>
                  </div>
                </div>

                {isPreviewing && (
                  <button
                    type="button"
                    onClick={() => {
                      setDevStage(null);
                      setDevMood(null);
                      setDevExprOverride(null);
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-md border border-hairline bg-surface py-1.5 text-[12px] font-medium text-accent transition-colors duration-150 hover:bg-accent-soft"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>恢复真实状态</span>
                  </button>
                )}
              </div>
            )}
          </div>
          )}
        </div>
      </BottomSheet>
    </>
  );
}

function StatCell({ label, value }: { label: string; value: number }) {
  const isLow = value < 35;
  return (
    <div className="rounded-lg bg-subtle/65 px-3 py-2.5">
      <div className="flex items-center justify-between text-[13px]">
        <span className="text-muted">{label}</span>
        <span
          className={`font-semibold tabular-nums ${
            isLow ? "text-warn" : "text-ink"
          }`}
        >
          {value}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface">
        <div
          className={`h-full rounded-full transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isLow ? "bg-warn" : "bg-accent"
          }`}
          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        />
      </div>
    </div>
  );
}
