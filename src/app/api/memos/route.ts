import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { memos } from "@/db/schema";
import { getSessionUser, isAdminAuthenticated } from "@/lib/auth";

const createMemoSchema = z.object({
  title: z.string().trim().max(120).nullable().optional(),
  content: z.string().trim().min(1, "请输入备忘内容"),
  tags: z.array(z.string().trim().min(1)).optional(),
  memoDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .or(z.literal("")),
  isPinned: z.boolean().default(false),
  isPublic: z.boolean().default(false),
});

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ memos: [], dbReady: false });
  }

  try {
    const authed = await isAdminAuthenticated();
    const db = getDb();
    const rows = authed
      ? await db
          .select()
          .from(memos)
          .where(eq(memos.isArchived, false))
          .orderBy(desc(memos.isPinned), desc(memos.updatedAt))
      : await db
          .select()
          .from(memos)
          .where(eq(memos.isPublic, true))
          .orderBy(desc(memos.isPinned), desc(memos.updatedAt));

    return NextResponse.json({ memos: rows, dbReady: true });
  } catch (error) {
    console.error("Memos GET error:", error);
    return NextResponse.json({ error: "读取备忘录失败" }, { status: 500 });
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
    const parsed = createMemoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const db = getDb();
    const [created] = await db
      .insert(memos)
      .values({
        title: d.title || null,
        content: d.content,
        tags: d.tags ?? [],
        memoDate: d.memoDate && d.memoDate.trim() ? d.memoDate.trim() : null,
        authorId: user.userId,
        isPinned: d.isPinned,
        isPublic: d.isPublic,
      })
      .returning();

    return NextResponse.json({ memo: created }, { status: 201 });
  } catch (error) {
    console.error("Memos POST error:", error);
    return NextResponse.json({ error: "保存备忘录失败" }, { status: 500 });
  }
}
