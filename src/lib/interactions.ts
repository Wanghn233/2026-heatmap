import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { itemComments, itemReactions } from "@/db/schema";

export type InteractionTargetType = "memo" | "meal";

export type ReactionItem = {
  id: number;
  userId: string;
  emoji: string;
};

export type CommentItem = {
  id: number;
  userId: string;
  content: string;
  isBoost: boolean;
  createdAt: string;
};

export async function loadInteractionsForTargets(
  targetType: InteractionTargetType,
  targetIds: number[],
): Promise<{
  reactionsByTarget: Map<number, ReactionItem[]>;
  commentsByTarget: Map<number, CommentItem[]>;
}> {
  const reactionsByTarget = new Map<number, ReactionItem[]>();
  const commentsByTarget = new Map<number, CommentItem[]>();

  if (targetIds.length === 0) {
    return { reactionsByTarget, commentsByTarget };
  }

  try {
    const db = getDb();
    const [reactionRows, commentRows] = await Promise.all([
      db
        .select()
        .from(itemReactions)
        .where(
          and(
            eq(itemReactions.targetType, targetType),
            inArray(itemReactions.targetId, targetIds),
          ),
        )
        .orderBy(asc(itemReactions.createdAt)),
      db
        .select()
        .from(itemComments)
        .where(
          and(
            eq(itemComments.targetType, targetType),
            inArray(itemComments.targetId, targetIds),
          ),
        )
        .orderBy(asc(itemComments.createdAt)),
    ]);

    for (const r of reactionRows) {
      const list = reactionsByTarget.get(r.targetId) ?? [];
      list.push({
        id: r.id,
        userId: r.userId,
        emoji: r.emoji,
      });
      reactionsByTarget.set(r.targetId, list);
    }

    for (const c of commentRows) {
      const list = commentsByTarget.get(c.targetId) ?? [];
      list.push({
        id: c.id,
        userId: c.userId,
        content: c.content,
        isBoost: c.isBoost,
        createdAt: c.createdAt.toISOString(),
      });
      commentsByTarget.set(c.targetId, list);
    }
  } catch {
    // Graceful fallback if tables haven't been synced yet
  }

  return { reactionsByTarget, commentsByTarget };
}
