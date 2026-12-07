import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import { meals } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";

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
    await db.delete(meals).where(eq(meals.id, mealId));
    return NextResponse.json({ success: true, id: mealId });
  } catch (error) {
    console.error("Meals DELETE error:", error);
    return NextResponse.json({ error: "删除记录失败" }, { status: 500 });
  }
}
