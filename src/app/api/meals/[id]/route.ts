import { and, eq, inArray, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import { itemComments, itemReactions, meals, mediaAssets } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";
import { deleteR2Object, type BucketType } from "@/lib/r2";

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
