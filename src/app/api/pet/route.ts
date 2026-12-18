import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { petLogs, petState } from "@/db/schema";
import { getSessionUser, isAdminAuthenticated } from "@/lib/auth";
import {
  getOrInitPetState,
  getPetSnapshot,
  getShanghaiDateString,
} from "@/lib/pet";

const patchPetSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "名字不能为空")
    .max(12, "名字最多 12 个字"),
});

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ pet: null, logs: [], dbReady: false });
  }

  try {
    const snapshot = await getPetSnapshot();
    return NextResponse.json({ ...snapshot, dbReady: true });
  } catch (error) {
    console.error("Pet GET error:", error);
    return NextResponse.json({ error: "读取花宝状态失败" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const parsed = patchPetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const db = getDb();
    await getOrInitPetState();
    await db
      .update(petState)
      .set({ name: parsed.data.name, updatedAt: new Date() })
      .where(eq(petState.id, 1));

    await db.insert(petLogs).values({
      userId: user.userId,
      action: "rename",
      summary: `给花宝起了新名字「${parsed.data.name}」`,
      expDelta: 0,
      dewDelta: 0,
      logDate: getShanghaiDateString(),
    });

    const snapshot = await getPetSnapshot();
    return NextResponse.json({ ...snapshot, ok: true });
  } catch (error) {
    console.error("Pet PATCH error:", error);
    return NextResponse.json({ error: "更新花宝名字失败" }, { status: 500 });
  }
}
