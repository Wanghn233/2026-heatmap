import { and, eq, inArray, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { itemComments, itemReactions, meals, mediaAssets } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";
import { deleteR2Object, type BucketType } from "@/lib/r2";

const updateMealSchema = z.object({
  mealDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]).optional(),
  note: z.string().trim().max(300).nullable().optional(),
  calories: z.number().int().min(0).max(9999).nullable().optional(),
  locationName: z.string().trim().max(120).nullable().optional(),
  locationLat: z.number().min(-90).max(90).nullable().optional(),
  locationLng: z.number().min(-180).max(180).nullable().optional(),
  isShared: z.boolean().optional(),
  mediaIds: z.array(z.number().int().positive()).max(12).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  const { id } = await context.params;
  const mealId = Number(id);
  if (!Number.isInteger(mealId) || mealId <= 0) {
    return NextResponse.json({ error: "无效的记录 ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateMealSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const updates: Record<string, unknown> = {};
    if (d.mealDate !== undefined) updates.mealDate = d.mealDate;
    if (d.mealType !== undefined) updates.mealType = d.mealType;
    if (d.note !== undefined) updates.note = d.note || null;
    if (d.calories !== undefined) updates.calories = d.calories ?? null;
    if (d.locationName !== undefined) {
      updates.locationName = d.locationName || null;
    }
    if (d.locationLat !== undefined) {
      updates.locationLat = d.locationLat ?? null;
    }
    if (d.locationLng !== undefined) {
      updates.locationLng = d.locationLng ?? null;
    }
    if (d.isShared !== undefined) updates.isShared = d.isShared;
    if (d.mediaIds !== undefined) {
      updates.mediaId = d.mediaIds[0] ?? null;
    }

    const db = getDb();
    const [existing] = await db
      .select()
      .from(meals)
      .where(eq(meals.id, mealId))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "记录不存在" }, { status: 404 });
    }

    const updated =
      Object.keys(updates).length > 0
        ? (
            await db
              .update(meals)
              .set(updates)
              .where(eq(meals.id, mealId))
              .returning()
          )[0]
        : existing;

    if (d.mediaIds !== undefined) {
      await db
        .update(mediaAssets)
        .set({ mealId: null })
        .where(eq(mediaAssets.mealId, mealId));
      if (d.mediaIds.length > 0) {
        await db
          .update(mediaAssets)
          .set({ mealId })
          .where(inArray(mediaAssets.id, d.mediaIds));
      }
    }

    const attached = await db
      .select()
      .from(mediaAssets)
      .where(eq(mediaAssets.mealId, mealId));

    const images = attached.map((a) => ({
      id: a.id,
      url: `/api/media/${a.id}/signed-url?raw=1`,
    }));
    if (images.length === 0 && updated.mediaId) {
      images.push({
        id: updated.mediaId,
        url: `/api/media/${updated.mediaId}/signed-url?raw=1`,
      });
    }

    return NextResponse.json({
      meal: {
        ...updated,
        images,
      },
    });
  } catch (error) {
    console.error("Meals PATCH error:", error);
    return NextResponse.json({ error: "更新记录失败" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  const { id } = await context.params;
  const mealId = Number(id);
  if (!Number.isInteger(mealId) || mealId <= 0) {
    return NextResponse.json({ error: "无效的记录 ID" }, { status: 400 });
  }

  try {
    const db = getDb();
    const [meal] = await db
      .select()
      .from(meals)
      .where(eq(meals.id, mealId))
      .limit(1);

    const linked = await db
      .select()
      .from(mediaAssets)
      .where(
        meal?.mediaId
          ? or(eq(mediaAssets.mealId, mealId), eq(mediaAssets.id, meal.mediaId))
          : eq(mediaAssets.mealId, mealId),
      );

    const deleted = await db
      .delete(meals)
      .where(eq(meals.id, mealId))
      .returning({ id: meals.id });

    if (deleted.length === 0) {
      return NextResponse.json({ error: "记录不存在" }, { status: 404 });
    }

    await Promise.all([
      db
        .delete(itemReactions)
        .where(
          and(
            eq(itemReactions.targetType, "meal"),
            eq(itemReactions.targetId, mealId),
          ),
        )
        .catch(() => {}),
      db
        .delete(itemComments)
        .where(
          and(
            eq(itemComments.targetType, "meal"),
            eq(itemComments.targetId, mealId),
          ),
        )
        .catch(() => {}),
      linked.length > 0
        ? db
            .delete(mediaAssets)
            .where(inArray(mediaAssets.id, linked.map((a) => a.id)))
        : Promise.resolve(),
      ...linked.map((asset) =>
        deleteR2Object(asset.bucketType as BucketType, asset.objectKey),
      ),
    ]);

    return NextResponse.json({ success: true, id: mealId });
  } catch (error) {
    console.error("Meals DELETE error:", error);
    return NextResponse.json({ error: "删除记录失败" }, { status: 500 });
  }
}
