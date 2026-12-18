import { and, desc, eq, gte, lte } from "drizzle-orm";
import { getDb } from "@/db";
import {
  dailyTasks,
  diaryEntries,
  expenses,
  meals,
  memos,
  petLogs,
  petState,
  type PetLog,
  type PetState,
} from "@/db/schema";
import {
  getPetSpriteUrl,
  PET_DAILY_LIMITS,
  PET_DEW_COSTS,
  resolvePetMood,
  resolvePetStage,
  type PetLogItem,
  type PetPayload,
} from "@/lib/pet-shared";

export type PetActionType =
  | "meal"
  | "meal_shared"
  | "memo"
  | "diary"
  | "expense"
  | "pat"
  | "clean"
  | "feed_dew"
  | "cure_lotus";

function clampStat(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function getShanghaiDateString(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function diffDays(fromStr: string, toStr: string): number {
  const [y1, m1, d1] = fromStr.split("-").map(Number);
  const [y2, m2, d2] = toStr.split("-").map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / 86_400_000);
}

export async function getOrInitPetState(): Promise<PetState> {
  const db = getDb();
  const existing = await db
    .select()
    .from(petState)
    .where(eq(petState.id, 1))
    .limit(1);
  if (existing[0]) return existing[0];

  const today = getShanghaiDateString();
  await db
    .insert(petState)
    .values({
      id: 1,
      name: "风铃花宝",
      exp: 0,
      hunger: 80,
      mood: 80,
      cleanliness: 85,
      dew: 30,
      lowDays: 0,
      isSick: false,
      lastSettledDate: today,
    })
    .onConflictDoNothing();

  const [created] = await db
    .select()
    .from(petState)
    .where(eq(petState.id, 1))
    .limit(1);
  return created;
}

export async function settlePetState(): Promise<PetState> {
  const db = getDb();
  const state = await getOrInitPetState();
  const today = getShanghaiDateString();
  const yesterday = addDays(today, -1);

  if (!state.lastSettledDate) {
    const [updated] = await db
      .update(petState)
      .set({ lastSettledDate: yesterday, updatedAt: new Date() })
      .where(eq(petState.id, 1))
      .returning();
    return updated ?? state;
  }

  if (state.lastSettledDate >= yesterday) {
    return state;
  }

  const gap = diffDays(state.lastSettledDate, yesterday);
  const daysToProcess = Math.min(gap, 14);
  const startDate = addDays(yesterday, -(daysToProcess - 1));

  const [mealRows, diaryRows, taskRows, memoRows, expenseRows] =
    await Promise.all([
      db
        .select({ mealDate: meals.mealDate })
        .from(meals)
        .where(
          and(gte(meals.mealDate, startDate), lte(meals.mealDate, yesterday)),
        ),
      db
        .select({ entryDate: diaryEntries.entryDate })
        .from(diaryEntries)
        .where(
          and(
            gte(diaryEntries.entryDate, startDate),
            lte(diaryEntries.entryDate, yesterday),
          ),
        ),
      db
        .select({ taskDate: dailyTasks.taskDate })
        .from(dailyTasks)
        .where(
          and(
            gte(dailyTasks.taskDate, startDate),
            lte(dailyTasks.taskDate, yesterday),
            eq(dailyTasks.status, "done"),
          ),
        ),
      db
        .select({ createdAt: memos.createdAt, memoDate: memos.memoDate })
        .from(memos)
        .where(gte(memos.createdAt, new Date(`${startDate}T00:00:00+08:00`))),
      db
        .select({ createdAt: expenses.createdAt })
        .from(expenses)
        .where(
          gte(expenses.createdAt, new Date(`${startDate}T00:00:00+08:00`)),
        ),
    ]);

  const mealDateSet = new Set(mealRows.map((r) => r.mealDate));
  const activityDateSet = new Set<string>();
  for (const r of diaryRows) activityDateSet.add(r.entryDate);
  for (const r of taskRows) activityDateSet.add(r.taskDate);
  for (const r of memoRows) {
    if (r.memoDate) activityDateSet.add(r.memoDate);
    activityDateSet.add(getShanghaiDateString(r.createdAt));
  }
  for (const r of expenseRows) {
    activityDateSet.add(getShanghaiDateString(r.createdAt));
  }

  let { hunger, mood, cleanliness, lowDays, isSick } = state;
  let missedMealDays = 0;

  for (let i = 0; i < daysToProcess; i += 1) {
    const dayStr = addDays(startDate, i);
    const hadMeal = mealDateSet.has(dayStr);
    const hadActivity = activityDateSet.has(dayStr);

    if (!hadMeal) {
      missedMealDays += 1;
      hunger = clampStat(hunger - 25);
      mood = clampStat(mood - 10);
    }

    if (!hadActivity && !hadMeal) {
      cleanliness = clampStat(cleanliness - 15);
    } else if (!hadActivity) {
      cleanliness = clampStat(cleanliness - 5);
    }

    const lowCount =
      (hunger < 20 ? 1 : 0) +
      (mood < 20 ? 1 : 0) +
      (cleanliness < 20 ? 1 : 0);
    if (lowCount >= 2) {
      lowDays += 1;
      if (lowDays >= 2) {
        isSick = true;
      }
    } else {
      lowDays = 0;
    }
  }

  const [updated] = await db
    .update(petState)
    .set({
      hunger,
      mood,
      cleanliness,
      lowDays,
      isSick,
      lastSettledDate: yesterday,
      updatedAt: new Date(),
    })
    .where(eq(petState.id, 1))
    .returning();

  if (missedMealDays > 0 || cleanliness < state.cleanliness) {
    const parts: string[] = [];
    if (missedMealDays > 0) {
      parts.push(`有 ${missedMealDays} 天未记录食记，肚子有点饿`);
    }
    if (isSick && !state.isSick) {
      parts.push("花瓣有点蔫掉了");
    }
    await db.insert(petLogs).values({
      userId: "system",
      action: "decay",
      summary:
        parts.length > 0 ? `每日结算：${parts.join("，")}` : "每日状态自然消耗",
      expDelta: 0,
      dewDelta: 0,
      logDate: today,
    });
  }

  return updated ?? state;
}

export async function getTodayPetMeta(today = getShanghaiDateString()) {
  const db = getDb();
  const todayLogs = await db
    .select()
    .from(petLogs)
    .where(eq(petLogs.logDate, today));

  let pat = 0;
  let clean = 0;
  const activeUsers = new Set<string>();

  for (const l of todayLogs) {
    if (l.action === "pat") pat += 1;
    if (l.action === "clean") clean += 1;
    if (
      (l.userId === "user1" || l.userId === "user2") &&
      l.action !== "rename"
    ) {
      activeUsers.add(l.userId);
    }
  }

  return {
    pat,
    clean,
    activeUsers,
    synergyActive: activeUsers.has("user1") && activeUsers.has("user2"),
  };
}

export function formatPetPayload(
  state: PetState,
  todayCounts: { pat: number; clean: number; synergyActive: boolean },
): PetPayload {
  const stageInfo = resolvePetStage(state.exp);
  const visualMood = resolvePetMood({
    isSick: state.isSick,
    hunger: state.hunger,
    mood: state.mood,
    cleanliness: state.cleanliness,
  });
  return {
    id: state.id,
    name: state.name,
    exp: state.exp,
    hunger: state.hunger,
    mood: state.mood,
    cleanliness: state.cleanliness,
    dew: state.dew,
    lowDays: state.lowDays,
    isSick: state.isSick,
    lastSettledDate: state.lastSettledDate,
    stageInfo,
    visualMood,
    spriteUrl: getPetSpriteUrl(stageInfo.stage, visualMood),
    todayCounts,
  };
}

export function formatPetLog(log: PetLog): PetLogItem {
  return {
    id: log.id,
    userId: log.userId,
    action: log.action,
    summary: log.summary,
    expDelta: log.expDelta,
    dewDelta: log.dewDelta,
    logDate: log.logDate,
    createdAt: log.createdAt.toISOString(),
  };
}

export async function getPetSnapshot() {
  const db = getDb();
  const state = await settlePetState();
  const [todayMeta, recentLogs] = await Promise.all([
    getTodayPetMeta(),
    db.select().from(petLogs).orderBy(desc(petLogs.createdAt)).limit(20),
  ]);

  return {
    pet: formatPetPayload(state, {
      pat: todayMeta.pat,
      clean: todayMeta.clean,
      synergyActive: todayMeta.synergyActive,
    }),
    logs: recentLogs.map(formatPetLog),
  };
}

export async function applyPetAction(params: {
  userId: "user1" | "user2";
  action: PetActionType;
  detail?: string;
}): Promise<{
  ok: boolean;
  error?: string;
  message?: string;
  leveledUp?: boolean;
  synergyBonus?: boolean;
  pet?: PetPayload;
  logs?: PetLogItem[];
}> {
  const db = getDb();
  const state = await settlePetState();
  const today = getShanghaiDateString();
  const todayMeta = await getTodayPetMeta(today);

  if (params.action === "pat" && todayMeta.pat >= PET_DAILY_LIMITS.pat) {
    return { ok: false, error: "今天已经摸摸 3 次啦，明天再继续宠它吧" };
  }
  if (params.action === "clean" && todayMeta.clean >= PET_DAILY_LIMITS.clean) {
    return { ok: false, error: "今天已经洗过 2 次泡泡浴啦，香喷喷的！" };
  }
  if (
    params.action === "feed_dew" &&
    state.dew < PET_DEW_COSTS.feed_dew
  ) {
    return {
      ok: false,
      error: `露珠不足，需要 ${PET_DEW_COSTS.feed_dew} 颗露珠`,
    };
  }
  if (
    params.action === "cure_lotus" &&
    state.dew < PET_DEW_COSTS.cure_lotus
  ) {
    return {
      ok: false,
      error: `露珠不足，需要 ${PET_DEW_COSTS.cure_lotus} 颗露珠兑换雪莲`,
    };
  }

  const otherUser = params.userId === "user1" ? "user2" : "user1";
  const synergyBonus = todayMeta.activeUsers.has(otherUser);

  let hunger = state.hunger;
  let mood = state.mood;
  let cleanliness = state.cleanliness;
  let dew = state.dew;
  let isSick = state.isSick;
  let lowDays = state.lowDays;
  let baseExp = 0;
  let dewDelta = 0;
  let summary = "";
  let message = "";

  switch (params.action) {
    case "meal":
      hunger = clampStat(hunger + 30);
      mood = clampStat(mood + 5);
      baseExp = 15;
      dewDelta = 5;
      isSick = false;
      lowDays = 0;
      summary = params.detail
        ? `上传食记「${params.detail}」，饱食度 +30`
        : "上传了食记，花宝吃饱饱（饱食 +30）";
      message = "吃饱喝足啦！饱食 +30";
      break;
    case "meal_shared":
      hunger = clampStat(hunger + 35);
      mood = clampStat(mood + 18);
      baseExp = 22;
      dewDelta = 8;
      isSick = false;
      lowDays = 0;
      summary = params.detail
        ? `一起吃「${params.detail}」，饱食 +35、心情 +18`
        : "两人一起吃饭打卡，花宝超开心（饱食 +35、心情 +18）";
      message = "一起吃饭最开心！饱食 +35、心情 +18";
      break;
    case "memo":
      cleanliness = clampStat(cleanliness + 12);
      mood = clampStat(mood + 5);
      baseExp = 10;
      dewDelta = 4;
      summary = "记了一条备忘，收获 4 颗露珠";
      message = "记录备忘，露珠 +4";
      break;
    case "diary":
      cleanliness = clampStat(cleanliness + 20);
      mood = clampStat(mood + 10);
      baseExp = 18;
      dewDelta = 6;
      summary = "写了施工日记，清洁 +20、露珠 +6";
      message = "施工日记达成！露珠 +6";
      break;
    case "expense":
      cleanliness = clampStat(cleanliness + 15);
      baseExp = 12;
      dewDelta = 4;
      summary = "记了一笔装修账目，清洁 +15、露珠 +4";
      message = "记账完成，露珠 +4";
      break;
    case "pat":
      mood = clampStat(mood + 12);
      baseExp = 5;
      dewDelta = 2;
      summary = "轻轻摸了摸头，心情 +12";
      message = "好舒服~ 心情 +12";
      break;
    case "clean":
      cleanliness = clampStat(cleanliness + 25);
      mood = clampStat(mood + 6);
      baseExp = 8;
      dewDelta = 2;
      summary = "洗了个香喷喷的泡泡浴，清洁 +25";
      message = "亮晶晶啦！清洁 +25";
      break;
    case "feed_dew":
      hunger = clampStat(hunger + 25);
      mood = clampStat(mood + 10);
      baseExp = 10;
      dewDelta = -PET_DEW_COSTS.feed_dew;
      summary = `用 ${PET_DEW_COSTS.feed_dew} 颗露珠喂了花蜜点心，饱食 +25`;
      message = "花蜜点心真甜！饱食 +25";
      break;
    case "cure_lotus":
      isSick = false;
      lowDays = 0;
      hunger = Math.max(hunger, 60);
      mood = Math.max(mood, 60);
      cleanliness = Math.max(cleanliness, 60);
      baseExp = 15;
      dewDelta = -PET_DEW_COSTS.cure_lotus;
      summary = `喂了一朵冰雪雪莲，花宝完全恢复元气啦`;
      message = "雪莲生效，花宝满血复活啦！";
      break;
  }

  const expDelta = synergyBonus ? Math.round(baseExp * 1.5) : baseExp;
  const oldStage = resolvePetStage(state.exp).stage;
  const newExp = state.exp + expDelta;
  const newStage = resolvePetStage(newExp).stage;
  const leveledUp = newStage > oldStage;
  dew = Math.max(0, dew + dewDelta);

  if (synergyBonus && expDelta > 0) {
    summary += "（双人默契 1.5× 成长）";
  }

  const [updated] = await db
    .update(petState)
    .set({
      exp: newExp,
      hunger,
      mood,
      cleanliness,
      dew,
      isSick,
      lowDays,
      lastInteractionAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(petState.id, 1))
    .returning();

  await db.insert(petLogs).values({
    userId: params.userId,
    action: params.action,
    summary,
    expDelta,
    dewDelta,
    logDate: today,
  });

  const recentLogs = await db
    .select()
    .from(petLogs)
    .orderBy(desc(petLogs.createdAt))
    .limit(20);

  const nextPat = todayMeta.pat + (params.action === "pat" ? 1 : 0);
  const nextClean = todayMeta.clean + (params.action === "clean" ? 1 : 0);
  const nextActiveUsers = new Set(todayMeta.activeUsers);
  nextActiveUsers.add(params.userId);

  return {
    ok: true,
    message: leveledUp
      ? `哇！进化到「${resolvePetStage(newExp).label}」啦！`
      : synergyBonus
        ? `${message}（双人默契×1.5）`
        : message,
    leveledUp,
    synergyBonus,
    pet: formatPetPayload(updated ?? state, {
      pat: nextPat,
      clean: nextClean,
      synergyActive:
        nextActiveUsers.has("user1") && nextActiveUsers.has("user2"),
    }),
    logs: recentLogs.map(formatPetLog),
  };
}
