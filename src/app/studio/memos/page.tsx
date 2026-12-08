import { desc, eq, inArray } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { mediaAssets, memos } from "@/db/schema";
import { StudioMemos, type MemoItem } from "@/components/studio-memos";
import { getSessionUser, getUserDisplayName } from "@/lib/auth";
import { loadInteractionsForTargets } from "@/lib/interactions";
import { getPublicAssetUrl } from "@/lib/r2";
import { DEMO_MEMOS } from "@/lib/demo-data";

export const dynamic = "force-dynamic";

export default async function StudioMemosPage() {
  const sessionUser = await getSessionUser();
  const currentUserId = sessionUser?.userId ?? "user1";
  const user1Name = getUserDisplayName("user1");
  const user2Name = getUserDisplayName("user2");

  let dbConnected = false;
  let initialMemos: MemoItem[] = DEMO_MEMOS;

  if (isDatabaseConfigured()) {
    try {
      const db = getDb();
      const rows = await db
        .select()
        .from(memos)
        .where(eq(memos.isArchived, false))
        .orderBy(desc(memos.isPinned), desc(memos.updatedAt));

      const memoIds = rows.map((m) => m.id);
      const [attached, { reactionsByTarget, commentsByTarget }] =
        await Promise.all([
          memoIds.length > 0
            ? db
                .select()
                .from(mediaAssets)
                .where(inArray(mediaAssets.memoId, memoIds))
            : Promise.resolve([]),
          loadInteractionsForTargets("memo", memoIds),
        ]);

      const imagesByMemo = new Map<number, { id: number; url: string }[]>();
      for (const a of attached) {
        if (!a.memoId) continue;
        const list = imagesByMemo.get(a.memoId) ?? [];
        list.push({
          id: a.id,
          url:
            a.bucketType === "public"
              ? getPublicAssetUrl(a.objectKey)
              : `/api/media/${a.id}/signed-url?raw=1`,
        });
        imagesByMemo.set(a.memoId, list);
      }

      dbConnected = true;
      initialMemos = rows.map((m) => ({
        id: m.id,
        title: m.title,
        content: m.content,
        tags: m.tags,
        memoDate: m.memoDate,
        locationName: m.locationName,
        locationLat: m.locationLat,
        locationLng: m.locationLng,
        isPinned: m.isPinned,
        isPublic: m.isPublic,
        updatedAt: m.updatedAt.toISOString().slice(0, 10),
        images: imagesByMemo.get(m.id) ?? [],
        reactions: reactionsByTarget.get(m.id) ?? [],
        comments: commentsByTarget.get(m.id) ?? [],
      }));
    } catch {
      // Fallback to demo data
    }
  }

  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
          备忘录
        </h1>
      </div>

      <StudioMemos
        initialMemos={initialMemos}
        currentUserId={currentUserId}
        user1Name={user1Name}
        user2Name={user2Name}
        dbConnected={dbConnected}
      />
    </div>
  );
}
