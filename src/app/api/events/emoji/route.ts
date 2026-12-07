import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { dailyMeta } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";

const emojiSchema = z.object({
  taskDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  emoji: z.string().max(16),
});

export async function PUT(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const parsed = emojiSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "参数无效" }, { status: 400 });
    }

    const db = getDb();
    const cleaned = parsed.data.emoji.trim();
    if (!cleaned) {
      await db
        .delete(dailyMeta)
        .where(eq(dailyMeta.taskDate, parsed.data.taskDate));
      return NextResponse.json({ taskDate: parsed.data.taskDate, emoji: "" });
    }

    await db
      .insert(dailyMeta)
      .values({
        taskDate: parsed.data.taskDate,
        emoji: cleaned,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: dailyMeta.taskDate,
        set: { emoji: cleaned, updatedAt: new Date() },
      });

    return NextResponse.json({ taskDate: parsed.data.taskDate, emoji: cleaned });
  } catch (error) {
    console.error("Events Emoji PUT error:", error);
    return NextResponse.json({ error: "保存图标失败" }, { status: 500 });
  }
}
