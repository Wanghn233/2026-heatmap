"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  Flame,
  ImagePlus,
  MapPin,
  Pencil,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { ImageLightbox, type LightboxImage } from "@/components/image-lightbox";
import { LocationPicker, type GeoCoords } from "@/components/location-picker";
import {
  MultiPhotoPicker,
  commitPhotoDrafts,
  createLocalPhotoItems,
  revokeLocalPhotoItems,
  type PhotoDraftItem,
} from "@/components/multi-photo-picker";
import { SocialBar } from "@/components/social-bar";
import { useStudioUser } from "@/components/studio-user-context";
import type { CommentItem, ReactionItem } from "@/lib/interactions";
import { readLocalCache, writeLocalCache } from "@/lib/local-cache";
import { consumePendingShareHandoff } from "@/lib/share-target";
import { calculateYunmaiMetrics } from "@/lib/yunmai-metrics";

export type MealRecordItem = {
  id: number;
  userId: string;
  mealDate: string;
  mealType: "breakfast" | "lunch" | "dinner" | "snack" | string;
  note: string | null;
  calories: number | null;
  locationName?: string | null;
  locationLat?: number | null;
  locationLng?: number | null;
  isShared: boolean;
  createdAt?: string | null;
  images: { id: number; url: string }[];
  reactions?: ReactionItem[];
  comments?: CommentItem[];
};

export type WeightRecordItem = {
  id: number;
  userId: string | null;
  weightKg: number;
  impedance: number | null;
  measuredDate: string;
  measuredTime: string;
  timeSlot: string;
  source: string;
};

const MEAL_TYPES = [
  { id: "breakfast", label: "早餐" },
  { id: "lunch", label: "午餐" },
  { id: "dinner", label: "晚餐" },
  { id: "snack", label: "加餐" },
] as const;

const MEAL_TYPE_LABELS: Record<string, string> = {
  breakfast: "早餐",
  lunch: "午餐",
  dinner: "晚餐",
  snack: "加餐",
};

const MEAL_TYPE_ORDER: Record<string, number> = {
  breakfast: 0,
  lunch: 1,
  dinner: 2,
  snack: 3,
};

const WEIGHT_USER_PROFILES = {
  user1: { birthDate: "2000-08-18", heightCm: 175, sex: "male" as const },
  user2: { birthDate: "2000-02-22", heightCm: 164, sex: "female" as const },
};

function getLocalTodayYmd(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function inferDefaultMealType(): "breakfast" | "lunch" | "dinner" | "snack" {
  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (minutes >= 5 * 60 && minutes < 10 * 60 + 30) return "breakfast";
  if (minutes >= 10 * 60 + 30 && minutes < 14 * 60 + 30) return "lunch";
  if (minutes >= 14 * 60 + 30 && minutes < 17 * 60) return "snack";
  if (minutes >= 17 * 60 && minutes < 21 * 60) return "dinner";
  return "snack";
}

function inferUserId(r: WeightRecordItem): "user1" | "user2" {
  if (r.userId === "user1" || r.userId === "user2") return r.userId;
  return r.weightKg >= 65 ? "user1" : "user2";
}

function getAge(birthDate: string, measuredDate: string): number {
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [y, m, d] = measuredDate.split("-").map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age -= 1;
  return age;
}

export function HealthWorkspace({
  initialMeals = [],
  initialWeights = [],
  currentUserId: propUserId,
  user1Name: propUser1Name,
  user2Name: propUser2Name,
  dbConnected = true,
}: {
  initialMeals?: MealRecordItem[];
  initialWeights?: WeightRecordItem[];
  currentUserId?: "user1" | "user2";
  user1Name?: string;
  user2Name?: string;
  dbConnected?: boolean;
}) {
  const studioUser = useStudioUser();
  const currentUserId = propUserId ?? studioUser.currentUserId;
  const user1Name = propUser1Name ?? studioUser.user1Name;
  const user2Name = propUser2Name ?? studioUser.user2Name;
  const searchParams = useSearchParams();
  const initialTab =
    searchParams.get("tab") === "weight" ? "weight" : "meals";
  const autoNewMeal = searchParams.get("action") === "new-meal";

  const [tab, setTab] = useState<"meals" | "weight">(initialTab);
  const [meals, setMeals] = useState<MealRecordItem[]>(initialMeals);
  const [weights, setWeights] = useState<WeightRecordItem[]>(initialWeights);
  const [hydrated, setHydrated] = useState(
    initialMeals.length > 0 || initialWeights.length > 0,
  );
  const [mealFilterUser, setMealFilterUser] = useState<
    "all" | "user1" | "user2"
  >("all");
  const [expandedWeightId, setExpandedWeightId] = useState<number | null>(null);

  // Inline Meal Composer State
  const [editingMeal, setEditingMeal] = useState<MealRecordItem | null>(null);
  const [mealDate, setMealDate] = useState(getLocalTodayYmd);
  const [mealType, setMealType] = useState<
    "breakfast" | "lunch" | "dinner" | "snack"
  >("lunch");
  const mealTypeTouchedRef = useRef(false);
  const [mealNote, setMealNote] = useState("");
  const [mealCalories, setMealCalories] = useState("");
  const [mealLocation, setMealLocation] = useState("");
  const [mealCoords, setMealCoords] = useState<GeoCoords | null>(null);
  const [mealShared, setMealShared] = useState(false);
  const [mealPhotos, setMealPhotos] = useState<PhotoDraftItem[]>([]);
  const [showMealPhotos, setShowMealPhotos] = useState(true);
  const [showMealLocation, setShowMealLocation] = useState(false);
  const [showMealCalories, setShowMealCalories] = useState(false);
  const [mealUploadProgress, setMealUploadProgress] = useState<string | null>(
    null,
  );
  const [savingMeal, setSavingMeal] = useState(false);
  const [mealError, setMealError] = useState<string | null>(null);
  const mealFormRef = useRef<HTMLFormElement | null>(null);
  const mealNoteRef = useRef<HTMLInputElement | null>(null);
  const [lightbox, setLightbox] = useState<{
    images: LightboxImage[];
    index: number;
  } | null>(null);

  // Inline Weight Composer State
  const [wKg, setWKg] = useState("");
  const [wImp, setWImp] = useState("");
  const [wDate, setWDate] = useState(getLocalTodayYmd);
  const [wTime, setWTime] = useState("08:00");
  const [savingWeight, setSavingWeight] = useState(false);
  const [weightError, setWeightError] = useState<string | null>(null);

  useEffect(() => {
    if (!mealTypeTouchedRef.current) {
      setMealType(inferDefaultMealType());
    }
  }, []);

  useEffect(() => {
    if (autoNewMeal) {
      setTab("meals");
      mealNoteRef.current?.focus();
    }
  }, [autoNewMeal]);

  useEffect(() => {
    const shared = consumePendingShareHandoff("meal");
    if (!shared) return;
    setTab("meals");
    if (shared.files.length > 0) {
      setShowMealPhotos(true);
      const items = createLocalPhotoItems(shared.files.slice(0, 6));
      setMealPhotos((prev) => [...prev, ...items].slice(0, 6));
    }
    const sharedNote = [shared.title, shared.text, shared.url]
      .filter(Boolean)
      .join(" ")
      .trim();
    if (sharedNote) {
      setMealNote((prev) => (prev.trim() ? prev : sharedNote));
    }
    mealFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  useEffect(() => {
    const cachedMeals = readLocalCache<MealRecordItem[]>("meals");
    const cachedWeights = readLocalCache<WeightRecordItem[]>("weights");
    if (cachedMeals || cachedWeights) {
      if (cachedMeals && cachedMeals.length > 0) setMeals(cachedMeals);
      if (cachedWeights && cachedWeights.length > 0) setWeights(cachedWeights);
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (dbConnected && meals.length > 0) {
      writeLocalCache("meals", meals);
    }
  }, [dbConnected, meals]);

  useEffect(() => {
    if (dbConnected && weights.length > 0) {
      writeLocalCache("weights", weights);
    }
  }, [dbConnected, weights]);

  useEffect(() => {
    if (!dbConnected) {
      setHydrated(true);
      return;
    }
    const syncLatest = async () => {
      try {
        const [mealsRes, weightRes] = await Promise.all([
          fetch("/api/meals", { cache: "no-store" }),
          fetch("/api/weight?limit=100", { cache: "no-store" }),
        ]);
        if (mealsRes.ok) {
          const data = await mealsRes.json().catch(() => ({}));
          if (data.dbReady && Array.isArray(data.meals)) {
            setMeals((prev) =>
              JSON.stringify(prev) === JSON.stringify(data.meals)
                ? prev
                : data.meals,
            );
            writeLocalCache("meals", data.meals);
          }
        }
        if (weightRes.ok) {
          const wData = await weightRes.json().catch(() => ({}));
          if (Array.isArray(wData.records)) {
            const normalized: WeightRecordItem[] = wData.records.map(
              (r: Record<string, unknown>) => ({
                id: Number(r.id),
                userId: (r.userId as string | null) ?? null,
                weightKg: Number(r.weightKg),
                impedance: r.impedance == null ? null : Number(r.impedance),
                measuredDate: String(r.measuredDate),
                measuredTime: String(r.measuredTime),
                timeSlot: String(r.timeSlot),
                source: String(r.source ?? "auto_push"),
              }),
            );
            setWeights((prev) =>
              JSON.stringify(prev) === JSON.stringify(normalized)
                ? prev
                : normalized,
            );
            writeLocalCache("weights", normalized);
          }
        }
      } catch {
        // Ignore offline errors
      } finally {
        setHydrated(true);
      }
    };
    syncLatest();
    const onVisible = () => {
      if (document.visibilityState === "visible") syncLatest();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [dbConnected]);

  const userName = (uid: string | null) =>
    uid === "user2" ? user2Name : user1Name;

  const filteredMeals = useMemo(() => {
    if (mealFilterUser === "all") return meals;
    return meals.filter((m) => m.isShared || m.userId === mealFilterUser);
  }, [meals, mealFilterUser]);

  const mealsByDate = useMemo(() => {
    const map = new Map<string, MealRecordItem[]>();
    for (const m of filteredMeals) {
      const list = map.get(m.mealDate) ?? [];
      list.push(m);
      map.set(m.mealDate, list);
    }
    return Array.from(map.entries())
      .sort(([dateA], [dateB]) => dateB.localeCompare(dateA))
      .map(([date, list]) => {
        const sorted = [...list].sort((a, b) => {
          const orderA = MEAL_TYPE_ORDER[a.mealType] ?? 99;
          const orderB = MEAL_TYPE_ORDER[b.mealType] ?? 99;
          if (orderA !== orderB) return orderA - orderB;
          const timeA = a.createdAt ? Date.parse(a.createdAt) : Number.NaN;
          const timeB = b.createdAt ? Date.parse(b.createdAt) : Number.NaN;
          if (Number.isFinite(timeA) && Number.isFinite(timeB) && timeA !== timeB) {
            return timeA - timeB;
          }
          return a.id - b.id;
        });
        return [date, sorted] as [string, MealRecordItem[]];
      });
  }, [filteredMeals]);

  const resetMealForm = () => {
    revokeLocalPhotoItems(mealPhotos);
    setEditingMeal(null);
    setMealDate(getLocalTodayYmd());
    setMealPhotos([]);
    setMealNote("");
    setMealCalories("");
    setMealLocation("");
    setMealCoords(null);
    setMealShared(false);
    setShowMealPhotos(true);
    setShowMealLocation(false);
    setShowMealCalories(false);
    setMealUploadProgress(null);
    setMealError(null);
    mealTypeTouchedRef.current = false;
    setMealType(inferDefaultMealType());
  };

  const startEditMeal = (meal: MealRecordItem) => {
    revokeLocalPhotoItems(mealPhotos);
    setEditingMeal(meal);
    setMealDate(meal.mealDate);
    const normalizedType: "breakfast" | "lunch" | "dinner" | "snack" =
      meal.mealType === "breakfast" ||
      meal.mealType === "lunch" ||
      meal.mealType === "dinner" ||
      meal.mealType === "snack"
        ? meal.mealType
        : "snack";
    mealTypeTouchedRef.current = true;
    setMealType(normalizedType);
    setMealNote(meal.note ?? "");
    setMealCalories(meal.calories != null ? String(meal.calories) : "");
    setMealLocation(meal.locationName ?? "");
    setMealCoords(
      meal.locationLat != null && meal.locationLng != null
        ? { lat: meal.locationLat, lng: meal.locationLng }
        : null,
    );
    setMealShared(Boolean(meal.isShared));
    setMealPhotos(
      meal.images.map((img) => ({
        kind: "existing" as const,
        id: img.id,
        url: img.url,
      })),
    );
    setShowMealPhotos(true);
    setShowMealLocation(Boolean(meal.locationName));
    setShowMealCalories(meal.calories != null);
    setMealUploadProgress(null);
    setMealError(null);
    mealFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleSaveMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mealNote.trim() && mealPhotos.length === 0) {
      setMealError("请拍一张照片或写一句备注");
      return;
    }

    setSavingMeal(true);
    setMealError(null);
    try {
      const { mediaIds } = await commitPhotoDrafts(
        mealPhotos,
        {
          preset: "meal",
          category: "meal_photo",
          isPublic: false,
        },
        (done, total) => setMealUploadProgress(`上传照片 ${done}/${total}...`),
      );
      setMealUploadProgress(null);

      const payload = {
        mealDate,
        mealType,
        note: mealNote.trim() || null,
        calories: mealCalories.trim() ? Number(mealCalories) : null,
        locationName: mealLocation.trim() || null,
        locationLat: mealCoords?.lat ?? null,
        locationLng: mealCoords?.lng ?? null,
        isShared: mealShared,
        mediaIds,
      };

      if (dbConnected) {
        const url = editingMeal ? `/api/meals/${editingMeal.id}` : "/api/meals";
        const method = editingMeal ? "PATCH" : "POST";
        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setMealError(data.error || "保存失败");
          setSavingMeal(false);
          return;
        }
        if (editingMeal) {
          setMeals((prev) =>
            prev.map((m) =>
              m.id === editingMeal.id
                ? {
                    ...m,
                    ...data.meal,
                    reactions: m.reactions,
                    comments: m.comments,
                  }
                : m,
            ),
          );
        } else {
          setMeals((prev) => [data.meal, ...prev]);
        }
      } else if (editingMeal) {
        setMeals((prev) =>
          prev.map((m) =>
            m.id === editingMeal.id
              ? {
                  ...m,
                  mealDate,
                  mealType,
                  note: payload.note,
                  calories: payload.calories,
                  locationName: payload.locationName,
                  locationLat: payload.locationLat,
                  locationLng: payload.locationLng,
                  isShared: mealShared,
                }
              : m,
          ),
        );
      } else {
        setMeals((prev) => [
          {
            id: Date.now(),
            userId: currentUserId,
            mealDate,
            mealType,
            note: payload.note,
            calories: payload.calories,
            locationName: payload.locationName,
            isShared: mealShared,
            images: [],
          },
          ...prev,
        ]);
      }

      resetMealForm();
    } catch (err) {
      setMealUploadProgress(null);
      setMealError(err instanceof Error ? err.message : "网络异常，请稍后重试");
    } finally {
      setSavingMeal(false);
    }
  };

  const handleDeleteMeal = async (id: number) => {
    if (!window.confirm("确定删除这条食记吗？")) return;
    setMeals((prev) => prev.filter((m) => m.id !== id));
    if (editingMeal?.id === id) {
      resetMealForm();
    }
    if (dbConnected) {
      await fetch(`/api/meals/${id}`, { method: "DELETE" }).catch(() => {});
    }
  };

  const handleSaveWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    const kg = Number(wKg);
    if (!Number.isFinite(kg) || kg <= 0) {
      setWeightError("请输入有效体重（kg）");
      return;
    }

    setSavingWeight(true);
    setWeightError(null);
    try {
      if (dbConnected) {
        const res = await fetch("/api/weight", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            weightKg: kg,
            impedance: wImp.trim() ? Number(wImp) : null,
            measuredDate: wDate,
            measuredTime: wTime,
            source: "manual_add",
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setWeightError(data.error || "保存失败");
          setSavingWeight(false);
          return;
        }
        setWeights((prev) => [
          {
            id: Number(data.record.id),
            userId: data.record.userId,
            weightKg: data.record.weightKg,
            impedance: data.record.impedance,
            measuredDate: data.record.measuredDate,
            measuredTime: data.record.measuredTime,
            timeSlot: data.record.timeSlot,
            source: data.record.source,
          },
          ...prev,
        ]);
      }
      setWKg("");
      setWImp("");
    } catch {
      setWeightError("网络异常，请稍后重试");
    } finally {
      setSavingWeight(false);
    }
  };

  const handleDeleteWeight = async (id: number) => {
    if (!window.confirm("确定删除这条体重记录吗？")) return;
    setWeights((prev) => prev.filter((w) => w.id !== id));
    if (dbConnected) {
      await fetch(`/api/weight?id=${id}`, { method: "DELETE" }).catch(() => {});
    }
  };

  const user1Weights = weights.filter((w) => inferUserId(w) === "user1");
  const user2Weights = weights.filter((w) => inferUserId(w) === "user2");

  const renderUserWeightCard = (name: string, list: WeightRecordItem[]) => {
    const latest = list[0];
    const prev = list[1];
    const delta =
      latest && prev ? Number((latest.weightKg - prev.weightKg).toFixed(1)) : null;
    return (
      <div className="rounded-xl border border-hairline bg-surface p-4">
        <p className="text-[13px] text-muted">{name}</p>
        <p className="mt-1 text-[22px] font-semibold text-ink tabular-nums">
          {latest ? `${latest.weightKg.toFixed(1)} kg` : "--"}
        </p>
        <p className="mt-1 text-[13px] text-muted tabular-nums">
          {delta != null
            ? `较上次 ${delta > 0 ? `+${delta}` : delta} kg`
            : latest
              ? latest.measuredDate
              : "暂无记录"}
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-hairline bg-surface p-0.5">
          <button
            type="button"
            onClick={() => setTab("meals")}
            className={`h-9 rounded-md px-3.5 text-[13px] font-medium transition-colors duration-150 ${
              tab === "meals"
                ? "bg-accent text-white"
                : "text-muted hover:text-ink"
            }`}
          >
            食记
          </button>
          <button
            type="button"
            onClick={() => setTab("weight")}
            className={`h-9 rounded-md px-3.5 text-[13px] font-medium transition-colors duration-150 ${
              tab === "weight"
                ? "bg-accent text-white"
                : "text-muted hover:text-ink"
            }`}
          >
            体重趋势
          </button>
        </div>
      </div>

      {/* MEALS TAB */}
      {tab === "meals" && (
        <div key="meals" className="animate-tab-enter space-y-5">
          {/* Inline Meal Composer / Editor Card (Memos style) */}
          <form
            ref={mealFormRef}
            onSubmit={handleSaveMeal}
            autoComplete="off"
            className="rounded-xl border border-hairline bg-surface p-4"
          >
            {editingMeal && (
              <div className="mb-3 flex items-center justify-between border-b border-hairline pb-2.5 text-[13px]">
                <span className="font-medium text-accent">
                  正在编辑：{editingMeal.mealDate}{" "}
                  {MEAL_TYPE_LABELS[editingMeal.mealType] ?? "加餐"}
                </span>
                <button
                  type="button"
                  onClick={resetMealForm}
                  className="inline-flex items-center gap-1 text-muted hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>取消编辑</span>
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {MEAL_TYPES.map((mt) => (
                  <button
                    key={mt.id}
                    type="button"
                    onClick={() => {
                      mealTypeTouchedRef.current = true;
                      setMealType(mt.id);
                    }}
                    className={`h-8 rounded-md border px-2.5 text-[13px] font-medium transition-colors duration-150 ${
                      mealType === mt.id
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-hairline bg-canvas text-muted hover:text-ink"
                    }`}
                  >
                    {mt.label}
                  </button>
                ))}
              </div>
              <input
                type="date"
                required
                value={mealDate}
                onChange={(e) => setMealDate(e.target.value)}
                className="h-8 rounded-md border border-hairline bg-canvas px-2 text-[13px] text-ink outline-none focus:border-accent tabular-nums"
              />
            </div>

            <input
              ref={mealNoteRef}
              type="text"
              autoComplete="off"
              data-form-type="other"
              value={mealNote}
              onChange={(e) => setMealNote(e.target.value)}
              placeholder="吃了什么？例如：鸡胸肉糙米饭、番茄牛腩面..."
              className="mt-3 w-full bg-transparent text-[16px] text-ink outline-none placeholder:text-muted/70"
            />

            {(showMealPhotos || mealPhotos.length > 0) && (
              <div className="mt-3">
                <MultiPhotoPicker
                  items={mealPhotos}
                  onChange={setMealPhotos}
                  maxCount={6}
                  disabled={savingMeal}
                  compact
                />
              </div>
            )}

            {(showMealLocation || mealLocation) && (
              <div className="mt-3">
                <LocationPicker
                  value={mealLocation}
                  onChange={setMealLocation}
                  onCoordsChange={setMealCoords}
                  disabled={savingMeal}
                  placeholder="餐厅或用餐地点"
                />
              </div>
            )}

            {(showMealCalories || mealCalories) && (
              <div className="mt-3">
                <input
                  type="number"
                  autoComplete="off"
                  data-form-type="other"
                  min={0}
                  value={mealCalories}
                  onChange={(e) => setMealCalories(e.target.value)}
                  placeholder="热量估算 kcal（例如：520）"
                  className="h-10 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                />
              </div>
            )}

            {mealError && (
              <p
                role="alert"
                className="mt-2.5 text-[13px] font-medium text-warn"
              >
                {mealError}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowMealPhotos((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[13px] transition-colors duration-150 ${
                    showMealPhotos || mealPhotos.length > 0
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-hairline bg-canvas text-muted hover:text-ink"
                  }`}
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>
                    照片{mealPhotos.length > 0 ? `(${mealPhotos.length})` : ""}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowMealLocation((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[13px] transition-colors duration-150 ${
                    showMealLocation || mealLocation
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-hairline bg-canvas text-muted hover:text-ink"
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>位置</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowMealCalories((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[13px] transition-colors duration-150 ${
                    showMealCalories || mealCalories
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-hairline bg-canvas text-muted hover:text-ink"
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" />
                  <span>热量</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMealShared((v) => !v)}
                  className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[13px] transition-colors duration-150 ${
                    mealShared
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-hairline bg-canvas text-muted hover:text-ink"
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>一起吃</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={
                  savingMeal || (!mealNote.trim() && mealPhotos.length === 0)
                }
                className="h-9 shrink-0 whitespace-nowrap rounded-lg bg-accent px-4 text-[13px] font-medium text-white transition-opacity duration-150 disabled:opacity-40"
              >
                {mealUploadProgress ??
                  (savingMeal ? "保存中..." : editingMeal ? "保存修改" : "保存食记")}
              </button>
            </div>
          </form>

          <div className="flex items-center gap-2">
            {(
              [
                { id: "all", label: "全部" },
                { id: "user1", label: user1Name },
                { id: "user2", label: user2Name },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMealFilterUser(opt.id)}
                className={`h-8 rounded-lg border px-3 text-[13px] font-medium transition-colors duration-150 ${
                  mealFilterUser === opt.id
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-hairline bg-surface text-muted hover:text-ink"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {!hydrated ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="overflow-hidden rounded-xl border border-hairline bg-surface"
                >
                  <div className="aspect-[4/3] w-full animate-pulse bg-subtle" />
                  <div className="space-y-2 p-3.5">
                    <div className="h-3.5 w-1/3 animate-pulse rounded bg-subtle" />
                    <div className="h-4 w-3/4 animate-pulse rounded bg-subtle" />
                  </div>
                </div>
              ))}
            </div>
          ) : mealsByDate.length === 0 ? (
            <div className="rounded-xl border border-hairline bg-surface p-8 text-center text-[13px] text-muted">
              暂无食记
            </div>
          ) : (
            <div className="space-y-5">
              {mealsByDate.map(([date, list]) => (
                <section key={date} className="space-y-2.5">
                  <h2 className="text-[13px] font-semibold text-muted tabular-nums">
                    {date}
                  </h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {list.map((meal) => (
                      <article
                        key={meal.id}
                        className="overflow-hidden rounded-xl border border-hairline bg-surface"
                      >
                        {meal.images.length === 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setLightbox({
                                images: [
                                  {
                                    url: meal.images[0].url,
                                    caption:
                                      meal.note ||
                                      MEAL_TYPE_LABELS[meal.mealType],
                                  },
                                ],
                                index: 0,
                              })
                            }
                            aria-label="查看大图"
                            className="block w-full cursor-zoom-in overflow-hidden border-b border-hairline bg-subtle"
                          >
                            <img
                              src={meal.images[0].url}
                              alt={meal.note || MEAL_TYPE_LABELS[meal.mealType]}
                              className="aspect-[4/3] w-full object-cover"
                            />
                          </button>
                        )}
                        {meal.images.length > 1 && (
                          <div
                            className={`grid gap-0.5 border-b border-hairline bg-hairline ${
                              meal.images.length === 2
                                ? "grid-cols-2"
                                : "grid-cols-3"
                            }`}
                          >
                            {meal.images.map((img, idx) => (
                              <button
                                key={img.id}
                                type="button"
                                onClick={() =>
                                  setLightbox({
                                    images: meal.images.map((i) => ({
                                      url: i.url,
                                      caption:
                                        meal.note ||
                                        MEAL_TYPE_LABELS[meal.mealType],
                                    })),
                                    index: idx,
                                  })
                                }
                                aria-label="查看大图"
                                className="block w-full cursor-zoom-in overflow-hidden bg-subtle"
                              >
                                <img
                                  src={img.url}
                                  alt=""
                                  className="aspect-square w-full object-cover"
                                />
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-[13px]">
                              <span className="font-semibold text-ink">
                                {MEAL_TYPE_LABELS[meal.mealType] ?? "加餐"}
                              </span>
                              <span className="text-muted">·</span>
                              <span className="text-muted">
                                {meal.isShared
                                  ? "一起吃"
                                  : userName(meal.userId)}
                              </span>
                              {meal.calories != null && (
                                <span className="text-muted tabular-nums">
                                  · {meal.calories} kcal
                                </span>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => startEditMeal(meal)}
                                aria-label="编辑食记"
                                className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteMeal(meal.id)}
                                aria-label="删除"
                                className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-warn"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          {meal.note && (
                            <p className="mt-1.5 text-[15px] text-ink">
                              {meal.note}
                            </p>
                          )}
                          {meal.locationName && (
                            <p className="mt-1.5 inline-flex items-center gap-1 text-[13px] text-muted">
                              <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
                              <span className="truncate">
                                {meal.locationName}
                              </span>
                            </p>
                          )}
                          <SocialBar
                            targetType="meal"
                            targetId={meal.id}
                            initialReactions={meal.reactions}
                            initialComments={meal.comments}
                            currentUserId={currentUserId}
                            user1Name={user1Name}
                            user2Name={user2Name}
                            dbConnected={dbConnected}
                            onReactionsChange={(next) =>
                              setMeals((prev) =>
                                prev.map((m) =>
                                  m.id === meal.id
                                    ? { ...m, reactions: next }
                                    : m,
                                ),
                              )
                            }
                            onCommentsChange={(next) =>
                              setMeals((prev) =>
                                prev.map((m) =>
                                  m.id === meal.id
                                    ? { ...m, comments: next }
                                    : m,
                                ),
                              )
                            }
                          />
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {/* WEIGHT TAB */}
      {tab === "weight" && (
        <div key="weight" className="animate-tab-enter space-y-5">
          <div className="grid grid-cols-2 gap-3">
            {renderUserWeightCard(user1Name, user1Weights)}
            {renderUserWeightCard(user2Name, user2Weights)}
          </div>

          {/* Inline Weight Entry Card */}
          <form
            onSubmit={handleSaveWeight}
            autoComplete="off"
            className="space-y-3 rounded-xl border border-hairline bg-surface p-4"
          >
            <p className="text-[13px] font-medium text-muted">
              记体重（{userName(currentUserId)}）
            </p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <input
                type="number"
                autoComplete="off"
                data-form-type="other"
                step="0.1"
                required
                value={wKg}
                onChange={(e) => setWKg(e.target.value)}
                placeholder="体重 kg"
                className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
              />
              <input
                type="number"
                autoComplete="off"
                data-form-type="other"
                step="1"
                value={wImp}
                onChange={(e) => setWImp(e.target.value)}
                placeholder="阻抗 Ω（选填）"
                className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
              />
              <input
                type="date"
                required
                value={wDate}
                onChange={(e) => setWDate(e.target.value)}
                className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-2.5 text-[15px] text-ink outline-none focus:border-accent"
              />
              <input
                type="time"
                required
                value={wTime}
                onChange={(e) => setWTime(e.target.value)}
                className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-2.5 text-[15px] text-ink outline-none focus:border-accent"
              />
            </div>

            {weightError && (
              <p role="alert" className="text-[13px] font-medium text-warn">
                {weightError}
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingWeight || !wKg.trim()}
                className="h-9 shrink-0 whitespace-nowrap rounded-lg bg-accent px-4 text-[13px] font-medium text-white transition-opacity duration-150 disabled:opacity-40"
              >
                {savingWeight ? "保存中..." : "保存体重"}
              </button>
            </div>
          </form>

          {!hydrated ? (
            <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="space-y-2 py-3.5">
                  <div className="h-4 w-1/3 animate-pulse rounded bg-subtle" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-subtle" />
                </div>
              ))}
            </div>
          ) : weights.length === 0 ? (
            <div className="rounded-xl border border-hairline bg-surface p-8 text-center text-[13px] text-muted">
              暂无体重记录
            </div>
          ) : (
            <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-4">
              {weights.map((r) => {
                const uid = inferUserId(r);
                const expanded = expandedWeightId === r.id;
                const profile = WEIGHT_USER_PROFILES[uid];
                const metrics = expanded
                  ? calculateYunmaiMetrics({
                      weightKg: r.weightKg,
                      impedance: r.impedance,
                      age: getAge(profile.birthDate, r.measuredDate),
                      heightCm: profile.heightCm,
                      sex: profile.sex,
                    })
                  : null;

                return (
                  <div key={r.id} className="py-3.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedWeightId(expanded ? null : r.id)
                      }
                      className="flex w-full items-center justify-between gap-3 text-left"
                    >
                      <div>
                        <p className="text-[15px] font-medium text-ink tabular-nums">
                          {userName(uid)} · {r.weightKg.toFixed(1)} kg
                        </p>
                        <p className="mt-0.5 text-[13px] text-muted tabular-nums">
                          {r.measuredDate} {r.measuredTime.slice(0, 5)} ·{" "}
                          {r.source === "auto_push" ? "自动同步" : "手动记录"}
                        </p>
                      </div>
                      <span className="text-muted">
                        {expanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </span>
                    </button>

                    {expanded && metrics && (
                      <div className="mt-3 space-y-3 border-t border-hairline pt-3">
                        <div className="grid grid-cols-3 gap-2 text-[13px] tabular-nums">
                          <div className="rounded-lg bg-subtle/70 p-2.5">
                            <span className="block text-muted">BMI</span>
                            <strong className="text-ink">{metrics.bmi}</strong>
                          </div>
                          <div className="rounded-lg bg-subtle/70 p-2.5">
                            <span className="block text-muted">体脂率</span>
                            <strong className="text-ink">
                              {metrics.fatPercent != null
                                ? `${metrics.fatPercent}%`
                                : "--"}
                            </strong>
                          </div>
                          <div className="rounded-lg bg-subtle/70 p-2.5">
                            <span className="block text-muted">肌肉率</span>
                            <strong className="text-ink">
                              {metrics.musclePercent != null
                                ? `${metrics.musclePercent}%`
                                : "--"}
                            </strong>
                          </div>
                          <div className="rounded-lg bg-subtle/70 p-2.5">
                            <span className="block text-muted">基础代谢</span>
                            <strong className="text-ink">
                              {metrics.bmr != null
                                ? `${Math.trunc(metrics.bmr)}`
                                : "--"}
                            </strong>
                          </div>
                          <div className="rounded-lg bg-subtle/70 p-2.5">
                            <span className="block text-muted">水分</span>
                            <strong className="text-ink">
                              {metrics.waterPercent != null
                                ? `${metrics.waterPercent}%`
                                : "--"}
                            </strong>
                          </div>
                          <div className="rounded-lg bg-subtle/70 p-2.5">
                            <span className="block text-muted">脂肪量</span>
                            <strong className="text-ink">
                              {metrics.fatMassJin != null
                                ? `${metrics.fatMassJin} 斤`
                                : "--"}
                            </strong>
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => handleDeleteWeight(r.id)}
                            className="inline-flex items-center gap-1 text-[13px] text-warn"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>删除记录</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ImageLightbox
        images={lightbox?.images ?? []}
        index={lightbox?.index ?? null}
        onClose={() => setLightbox(null)}
        onIndexChange={(next) =>
          setLightbox((prev) => (prev ? { ...prev, index: next } : null))
        }
      />
    </div>
  );
}
