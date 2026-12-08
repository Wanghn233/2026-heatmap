import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { itemComments, itemReactions } from "@/db/schema";
import { getSessionUser, isAdminAuthenticated } from "@/lib/auth";

const toggleReactionSchema = z.object({
  action: z.literal("toggle_reaction"),
  targetType: z.enum(["memo", "meal"]),
  targetId: z.number().int().positive(),
  emoji: z.string().trim().min(1, "请输入表情").max(16),
});

const addCommentSchema = z.object({
  action: z.literal("add_comment"),
  targetType: z.enum(["memo", "meal"]),
  targetId: z.number().int().positive(),
  content: z.string().trim().min(1, "请输入评论内容").max(500),
  isBoost: z.boolean().default(false),
});

const interactionSchema = z.discriminatedUnion("action", [
  toggleReactionSchema,
  addCommentSchema,
]);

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
    const parsed = interactionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const db = getDb();

    if (parsed.data.action === "toggle_reaction") {
      const { targetType, targetId, emoji } = parsed.data;
      const existing = await db
        .select()
        .from(itemReactions)
        .where(
          and(
            eq(itemReactions.targetType, targetType),
            eq(itemReactions.targetId, targetId),
            eq(itemReactions.userId, user.userId),
            eq(itemReactions.emoji, emoji),
          ),
        )
        .limit(1);

      if (existing.length > 0) {
        await db
          .delete(itemReactions)
          .where(eq(itemReactions.id, existing[0].id));
        return NextResponse.json({
          added: false,
          removedId: existing[0].id,
        });
      }

      const [created] = await db
        .insert(itemReactions)
        .values({
          targetType,
          targetId,
          userId: user.userId,
          emoji,
        })
        .returning();

      return NextResponse.json(
        {
          added: true,
          reaction: {
            id: created.id,
            userId: created.userId,
            emoji: created.emoji,
          },
        },
        { status: 201 },
      );
    }

    const { targetType, targetId, content, isBoost } = parsed.data;
    const [created] = await db
      .insert(itemComments)
      .values({
        targetType,
        targetId,
        userId: user.userId,
        content,
        isBoost,
      })
      .returning();

    return NextResponse.json(
      {
        comment: {
          id: created.id,
          userId: created.userId,
          content: created.content,
          isBoost: created.isBoost,
          createdAt: created.createdAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Interactions POST error:", error);
    return NextResponse.json({ error: "操作失败，请稍后重试" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const commentId = Number(searchParams.get("commentId"));
  if (!Number.isInteger(commentId) || commentId <= 0) {
    return NextResponse.json({ error: "无效的评论 ID" }, { status: 400 });
  }

  try {
    const db = getDb();
    await db.delete(itemComments).where(eq(itemComments.id, commentId));
    return NextResponse.json({ success: true, id: commentId });
  } catch (error) {
    console.error("Interactions DELETE error:", error);
    return NextResponse.json({ error: "删除评论失败" }, { status: 500 });
  }
}
