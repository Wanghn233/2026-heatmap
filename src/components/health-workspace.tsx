"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Loader2,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { uploadImageFile } from "@/lib/upload-client";
import { calculateYunmaiMetrics } from "@/lib/yunmai-metrics";

export type MealRecordItem = {
  id: number;
  userId: string;
  mealDate: string;
  mealType: "breakfast" | "lunch" | "dinner" | "snack" | string;
  note: string | null;
  calories: number | null;
  isShared: boolean;
  photoUrl: string | null;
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

const MEAL_TYPE_LABELS: Record<string, string> = {
  breakfast: "早餐",
  lunch: "午餐",
  dinner: "晚餐",
  snack: "加餐",
};

const WEIGHT_USER_PROFILES = {
  user1: { birthDate: "2000-08-18", heightCm: 175, sex: "male" as const },
  user2: { birthDate: "2000-02-22", heightCm: 164, sex: "female" as const },
};

function getLocalTodayYmd(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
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
  initialMeals,
  initialWeights,
  currentUserId,
  user1Name,
  user2Name,
  dbConnected = true,
}: {
  initialMeals: MealRecordItem[];
  initialWeights: WeightRecordItem[];
  currentUserId: "user1" | "user2";
  user1Name: string;
  user2Name: string;
  dbConnected?: boolean;
}) {
  const searchParams = useSearchParams();
  const initialTab =
    searchParams.get("tab") === "weight" ? "weight" : "meals";
  const autoNewMeal = searchParams.get("action") === "new-meal";

  const [tab, setTab] = useState<"meals" | "weight">(initialTab);
  const [meals, setMeals] = useState<MealRecordItem[]>(initialMeals);
  const [weights, setWeights] = useState<WeightRecordItem[]>(initialWeights);
  const [mealFilterUser, setMealFilterUser] = useState<"all" | "user1" | "user2">("all");
  const [expandedWeightId, setExpandedWeightId] = useState<number | null>(null);

  // Add Meal Bottom Sheet
  const [mealSheetOpen, setMealSheetOpen] = useState(false);
  const [mealDate, setMealDate] = useState(getLocalTodayYmd);
  const [mealType, setMealType] = useState<"breakfast" | "lunch" | "dinner" | "snack">("lunch");
  const [mealNote, setMealNote] = useState("");
  const [mealCalories, setMealCalories] = useState("");
  const [mealShared, setMealShared] = useState(false);
  const [mealPhoto, setMealPhoto] = useState<{ id: number; url: string } | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingMeal, setSavingMeal] = useState(false);
  const [mealError, setMealError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const autoOpenedRef = useRef(false);

  // Add Weight Bottom Sheet
  const [weightSheetOpen, setWeightSheetOpen] = useState(false);
  const [wKg, setWKg] = useState("");
  const [wImp, setWImp] = useState("");
  const [wDate, setWDate] = useState(getLocalTodayYmd);
  const [wTime, setWTime] = useState("08:00");
  const [savingWeight, setSavingWeight] = useState(false);
  const [weightError, setWeightError] = useState<string | null>(null);

  useEffect(() => {
    if (autoNewMeal && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      setTab("meals");
      setMealSheetOpen(true);
    }
  }, [autoNewMeal]);

  const userName = (uid: string | null) =>
    uid === "user2" ? user2Name : user1Name;

  const filteredMeals = useMemo(() => {
    if (mealFilterUser === "all") return meals;
    return meals.filter(
      (m) => m.isShared || m.userId === mealFilterUser,
    );
  }, [meals, mealFilterUser]);

  const mealsByDate = useMemo(() => {
    const map = new Map<string, MealRecordItem[]>();
    for (const m of filteredMeals) {
      const list = map.get(m.mealDate) ?? [];
      list.push(m);
      map.set(m.mealDate, list);
    }
    return Array.from(map.entries());
  }, [filteredMeals]);

  const handleMealPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setMealError(null);
    setUploadingPhoto(true);
    try {
      const uploaded = await uploadImageFile(file, {
        preset: "meal",
        category: "meal_photo",
        isPublic: false,
      });
      setMealPhoto({
        id: uploaded.id,
        url: `/api/media/${uploaded.id}/signed-url?raw=1`,
      });
    } catch (err) {
      setMealError(err instanceof Error ? err.message : "上传失败");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mealNote.trim() && !mealPhoto) {
      setMealError("请拍一张照片或写一句备注");
      return;
    }

    setSavingMeal(true);
    setMealError(null);
    try {
      const payload = {
        mealDate,
        mealType,
        note: mealNote.trim() || null,
        calories: mealCalories.trim() ? Number(mealCalories) : null,
        isShared: mealShared,
        mediaId: mealPhoto?.id ?? null,
      };

      if (dbConnected) {
        const res = await fetch("/api/meals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setMealError(data.error || "保存失败");
          setSavingMeal(false);
          return;
        }
        setMeals((prev) => [data.meal, ...prev]);
      } else {
        setMeals((prev) => [
          {
            id: Date.now(),
            userId: currentUserId,
            mealDate,
            mealType,
            note: payload.note,
            calories: payload.calories,
            isShared: mealShared,
            photoUrl: mealPhoto?.url ?? null,
          },
          ...prev,
        ]);
      }

      setMealNote("");
      setMealCalories("");
      setMealShared(false);
      setMealPhoto(null);
      setMealSheetOpen(false);
    } catch {
      setMealError("网络异常，请稍后重试");
    } finally {
      setSavingMeal(false);
    }
  };

  const handleDeleteMeal = async (id: number) => {
    if (!window.confirm("确定删除这条三餐记录吗？")) return;
    setMeals((prev) => prev.filter((m) => m.id !== id));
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
      setWeightSheetOpen(false);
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
      {/* Top segmented switcher */}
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
            三餐打卡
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

        <button
          type="button"
          onClick={() =>
            tab === "meals"
              ? setMealSheetOpen(true)
              : setWeightSheetOpen(true)
          }
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[13px] font-medium text-white"
        >
          <Plus className="h-4 w-4" />
          <span>{tab === "meals" ? "拍一餐" : "记体重"}</span>
        </button>
      </div>

      {/* MEALS TAB */}
      {tab === "meals" && (
        <div className="space-y-4">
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

          {mealsByDate.length === 0 ? (
            <div className="rounded-xl border border-hairline bg-surface p-8 text-center">
              <p className="text-[15px] font-medium text-ink">还没有三餐打卡记录</p>
              <p className="mt-1 text-[13px] text-muted">
                点右上角「拍一餐」，随手拍下今天吃了什么，支持两人一起吃共享记录。
              </p>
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
                        {meal.photoUrl && (
                          <img
                            src={meal.photoUrl}
                            alt={meal.note || MEAL_TYPE_LABELS[meal.mealType]}
                            className="aspect-[4/3] w-full border-b border-hairline bg-subtle object-cover"
                          />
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
                            <button
                              type="button"
                              onClick={() => handleDeleteMeal(meal.id)}
                              aria-label="删除"
                              className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-warn"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {meal.note && (
                            <p className="mt-1.5 text-[15px] text-ink">
                              {meal.note}
                            </p>
                          )}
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
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {renderUserWeightCard(user1Name, user1Weights)}
            {renderUserWeightCard(user2Name, user2Weights)}
          </div>

          {weights.length === 0 ? (
            <div className="rounded-xl border border-hairline bg-surface p-8 text-center text-[13px] text-muted">
              暂无体重记录，等待自动同步或点击右上角「记体重」手动添加。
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

      {/* Add Meal Bottom Sheet */}
      <BottomSheet
        open={mealSheetOpen}
        onClose={() => setMealSheetOpen(false)}
        title="记录一餐"
      >
        <form onSubmit={handleSaveMeal} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-medium text-muted">
                日期
              </label>
              <input
                type="date"
                required
                value={mealDate}
                onChange={(e) => setMealDate(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-[13px] font-medium text-muted">
                餐次
              </label>
              <select
                value={mealType}
                onChange={(e) =>
                  setMealType(
                    e.target.value as
                      | "breakfast"
                      | "lunch"
                      | "dinner"
                      | "snack",
                  )
                }
                className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
              >
                <option value="breakfast">早餐</option>
                <option value="lunch">午餐</option>
                <option value="dinner">晚餐</option>
                <option value="snack">加餐</option>
              </select>
            </div>
          </div>

          {/* Meal photo capture (auto 300KB WebP private upload) */}
          <div className="space-y-2">
            <span className="block text-[13px] font-medium text-muted">
              美食照片（自动压缩优化，仅两人可见）
            </span>
            {mealPhoto ? (
              <div className="relative overflow-hidden rounded-xl border border-hairline bg-subtle">
                <img
                  src={mealPhoto.url}
                  alt="已上传照片"
                  className="aspect-[4/3] w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setMealPhoto(null)}
                  aria-label="移除照片"
                  className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => fileRef.current?.click()}
                className="flex h-28 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-hairline bg-canvas text-[13px] text-muted transition-colors duration-150 hover:border-accent hover:text-ink"
              >
                {uploadingPhoto ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin text-accent" />
                    <span>压缩上传中...</span>
                  </>
                ) : (
                  <>
                    <Camera className="h-5 w-5 text-accent" />
                    <span>拍照或从相册选择</span>
                  </>
                )}
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleMealPhotoChange}
              className="hidden"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-muted">
              吃了什么（选填）
            </label>
            <input
              type="text"
              value={mealNote}
              onChange={(e) => setMealNote(e.target.value)}
              placeholder="例如：鸡胸肉糙米饭、番茄牛腩面..."
              className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
            />
          </div>

          <div>
            <label className="block text-[13px] font-medium text-muted">
              热量估算 kcal（选填）
            </label>
            <input
              type="number"
              min={0}
              value={mealCalories}
              onChange={(e) => setMealCalories(e.target.value)}
              placeholder="例如：520"
              className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
            />
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-hairline bg-canvas px-3.5 py-3">
            <span className="flex items-center gap-2 text-[15px] font-medium text-ink">
              <Users className="h-4 w-4 text-accent" />
              <span>两人一起吃（双方共享）</span>
            </span>
            <input
              type="checkbox"
              checked={mealShared}
              onChange={(e) => setMealShared(e.target.checked)}
              className="h-5 w-5 accent-[var(--accent)]"
            />
          </label>

          {mealError && (
            <p role="alert" className="text-[13px] font-medium text-warn">
              {mealError}
            </p>
          )}

          <button
            type="submit"
            disabled={savingMeal || uploadingPhoto}
            className="flex h-11 w-full items-center justify-center rounded-lg bg-accent text-[15px] font-medium text-white disabled:opacity-50"
          >
            {savingMeal ? "保存中..." : "保存打卡"}
          </button>
        </form>
      </BottomSheet>

      {/* Add Weight Bottom Sheet */}
      <BottomSheet
        open={weightSheetOpen}
        onClose={() => setWeightSheetOpen(false)}
        title={`手动记体重（${userName(currentUserId)}）`}
      >
        <form onSubmit={handleSaveWeight} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-medium text-muted">
                体重（kg）
              </label>
              <input
                type="number"
                step="0.1"
                required
                value={wKg}
                onChange={(e) => setWKg(e.target.value)}
                placeholder="例如：68.5"
                className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-[13px] font-medium text-muted">
                阻抗 Ω（选填）
              </label>
              <input
                type="number"
                step="1"
                value={wImp}
                onChange={(e) => setWImp(e.target.value)}
                placeholder="例如：515"
                className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-medium text-muted">
                日期
              </label>
              <input
                type="date"
                required
                value={wDate}
                onChange={(e) => setWDate(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-[13px] font-medium text-muted">
                时间
              </label>
              <input
                type="time"
                required
                value={wTime}
                onChange={(e) => setWTime(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
              />
            </div>
          </div>

          {weightError && (
            <p role="alert" className="text-[13px] font-medium text-warn">
              {weightError}
            </p>
          )}

          <button
            type="submit"
            disabled={savingWeight}
            className="flex h-11 w-full items-center justify-center rounded-lg bg-accent text-[15px] font-medium text-white disabled:opacity-50"
          >
            {savingWeight ? "保存中..." : "保存体重"}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
