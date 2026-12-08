import { Suspense } from "react";
import { desc, inArray } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { meals, mediaAssets, weightRecords } from "@/db/schema";
import {
  HealthWorkspace,
  type MealRecordItem,
  type WeightRecordItem,
} from "@/components/health-workspace";
import { getSessionUser, getUserDisplayName } from "@/lib/auth";
import { loadInteractionsForTargets } from "@/lib/interactions";
import { DEMO_WEIGHTS } from "@/lib/demo-data";

export const dynamic = "force-dynamic";

export default async function StudioWeightPage() {
  const sessionUser = await getSessionUser();
  const currentUserId = sessionUser?.userId ?? "user1";
  const user1Name = getUserDisplayName("user1");
  const user2Name = getUserDisplayName("user2");

  let dbConnected = false;
  let initialMeals: MealRecordItem[] = [];
  let initialWeights: WeightRecordItem[] = DEMO_WEIGHTS.map((w) => ({
    ...w,
    userId: "user1",
    source: "auto_push",
  }));

  if (isDatabaseConfigured()) {
    try {
      const db = getDb();
      const [dbMeals, dbWeights] = await Promise.all([
        db
          .select()
          .from(meals)
          .orderBy(desc(meals.mealDate), desc(meals.createdAt))
          .limit(100),
        db
          .select()
          .from(weightRecords)
          .orderBy(desc(weightRecords.measuredAt))
          .limit(100),
      ]);

      const mealIds = dbMeals.map((m) => m.id);
      const [attached, { reactionsByTarget, commentsByTarget }] =
        await Promise.all([
          mealIds.length > 0
            ? db
                .select()
                .from(mediaAssets)
                .where(inArray(mediaAssets.mealId, mealIds))
            : Promise.resolve([]),
          loadInteractionsForTargets("meal", mealIds),
        ]);

      const imagesByMeal = new Map<number, { id: number; url: string }[]>();
      for (const a of attached) {
        if (!a.mealId) continue;
        const list = imagesByMeal.get(a.mealId) ?? [];
        list.push({
          id: a.id,
          url: `/api/media/${a.id}/signed-url?raw=1`,
        });
        imagesByMeal.set(a.mealId, list);
      }

      dbConnected = true;
      initialMeals = dbMeals.map((m) => {
        const images = imagesByMeal.get(m.id) ?? [];
        if (images.length === 0 && m.mediaId) {
          images.push({
            id: m.mediaId,
            url: `/api/media/${m.mediaId}/signed-url?raw=1`,
          });
        }
        return {
          id: m.id,
          userId: m.userId,
          mealDate: m.mealDate,
          mealType: m.mealType,
          note: m.note,
          calories: m.calories,
          locationName: m.locationName,
          locationLat: m.locationLat,
          locationLng: m.locationLng,
          isShared: m.isShared,
          images,
          reactions: reactionsByTarget.get(m.id) ?? [],
          comments: commentsByTarget.get(m.id) ?? [],
        };
      });
      initialWeights = dbWeights.map((w) => ({
        id: w.id,
        userId: w.userId,
        weightKg: Number(w.weightKg),
        impedance: w.impedance == null ? null : Number(w.impedance),
        measuredDate: w.measuredDate,
        measuredTime: w.measuredTime,
        timeSlot: w.timeSlot,
        source: w.source,
      }));
    } catch {
      // Fallback gracefully
    }
  }

  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
          饮食与体重
        </h1>
      </div>

      <Suspense
        fallback={
          <div className="rounded-xl border border-hairline bg-surface p-6 text-[13px] text-muted">
            加载中...
          </div>
        }
      >
        <HealthWorkspace
          initialMeals={initialMeals}
          initialWeights={initialWeights}
          currentUserId={currentUserId}
          user1Name={user1Name}
          user2Name={user2Name}
          dbConnected={dbConnected}
        />
      </Suspense>
    </div>
  );
}
