import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { meals } from "@/db/schema";
import { getSessionUser, isAdminAuthenticated } from "@/lib/auth";

const createMealSchema = z.object({
  mealDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  mealType: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  note: z.string().trim().max(300).nullable().optional(),
  calories: z.number().int().min(0).max(9999).nullable().optional(),
  isShared: z.boolean().default(false),
  mediaId: z.number().int().positive().nullable().optional(),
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

    const formatted = rows.map((m) => ({
      ...m,
      photoUrl: m.mediaId ? `/api/media/${m.mediaId}/signed-url?raw=1` : null,
    }));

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
    const db = getDb();
    const [created] = await db
      .insert(meals)
      .values({
        userId: user.userId,
        mealDate: d.mealDate,
        mealType: d.mealType,
        note: d.note || null,
        calories: d.calories ?? null,
        isShared: d.isShared,
        mediaId: d.mediaId ?? null,
      })
      .returning();

    return NextResponse.json(
      {
        meal: {
          ...created,
          photoUrl: created.mediaId
            ? `/api/media/${created.mediaId}/signed-url?raw=1`
            : null,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Meals POST error:", error);
    return NextResponse.json({ error: "保存三餐记录失败" }, { status: 500 });
  }
}
