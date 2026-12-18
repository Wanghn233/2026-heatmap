import { desc, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { meals, mediaAssets } from "@/db/schema";
import { getSessionUser, isAdminAuthenticated } from "@/lib/auth";
import { loadInteractionsForTargets } from "@/lib/interactions";
import { applyPetAction } from "@/lib/pet";

const createMealSchema = z.object({
  mealDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  note: z.string().trim().max(300).nullable().optional(),
  calories: z.number().int().min(0).max(9999).nullable().optional(),
  locationName: z.string().trim().max(120).nullable().optional(),
  locationLat: z.number().min(-90).max(90).nullable().optional(),
  locationLng: z.number().min(-180).max(180).nullable().optional(),
  isShared: z.boolean().default(false),
  mediaId: z.number().int().positive().nullable().optional(),
  mediaIds: z.array(z.number().int().positive()).optional(),
});

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ meals: [], dbReady: false });
  }

  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(meals)
      .orderBy(desc(meals.mealDate), desc(meals.createdAt))
      .limit(120);

    const mealIds = rows.map((m) => m.id);
    const attached =
      mealIds.length > 0
        ? await db
            .select()
            .from(mediaAssets)
            .where(inArray(mediaAssets.mealId, mealIds))
        : [];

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

    const { reactionsByTarget, commentsByTarget } = await loadInteractionsForTargets(
      "meal",
      mealIds,
    );

    const formatted = rows.map((m) => {
      const images = imagesByMeal.get(m.id) ?? [];
      if (images.length === 0 && m.mediaId) {
        images.push({
          id: m.mediaId,
          url: `/api/media/${m.mediaId}/signed-url?raw=1`,
        });
      }
      return {
        ...m,
        images,
        reactions: reactionsByTarget.get(m.id) ?? [],
        comments: commentsByTarget.get(m.id) ?? [],
      };
    });

    return NextResponse.json({ meals: formatted, dbReady: true });
  } catch (error) {
    console.error("Meals GET error:", error);
    return NextResponse.json({ error: "读取三餐记录失败" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const parsed = createMealSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const ids =
      d.mediaIds && d.mediaIds.length > 0
        ? d.mediaIds
        : d.mediaId
          ? [d.mediaId]
          : [];

    const db = getDb();
    const [created] = await db
      .insert(meals)
      .values({
        userId: user.userId,
        mealDate: d.mealDate,
        mealType: d.mealType,
        note: d.note || null,
        calories: d.calories ?? null,
        locationName: d.locationName || null,
        locationLat: d.locationLat ?? null,
        locationLng: d.locationLng ?? null,
        isShared: d.isShared,
        mediaId: ids[0] ?? null,
      })
      .returning();

    if (ids.length > 0) {
      await db
        .update(mediaAssets)
        .set({ mealId: created.id })
        .where(inArray(mediaAssets.id, ids));
    }

    await applyPetAction({
      userId: user.userId,
      action: d.isShared ? "meal_shared" : "meal",
      detail: d.note?.slice(0, 18) || undefined,
    }).catch((err) => console.error("Pet meal hook error:", err));

    return NextResponse.json(
      {
        meal: {
          ...created,
          images: ids.map((id) => ({
            id,
            url: `/api/media/${id}/signed-url?raw=1`,
          })),
          reactions: [],
          comments: [],
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Meals POST error:", error);
    return NextResponse.json({ error: "保存三餐记录失败" }, { status: 500 });
  }
}
