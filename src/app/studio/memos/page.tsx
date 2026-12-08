import { desc, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { memos } from "@/db/schema";
import { StudioMemos, type MemoItem } from "@/components/studio-memos";
import { DEMO_MEMOS } from "@/lib/demo-data";

export const dynamic = "force-dynamic";

export default async function StudioMemosPage() {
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

      dbConnected = true;
      initialMemos = rows.map((m) => ({
        id: m.id,
        title: m.title,
        content: m.content,
        tags: m.tags,
        memoDate: m.memoDate,
        isPinned: m.isPinned,
        isPublic: m.isPublic,
        updatedAt: m.updatedAt.toISOString().slice(0, 10),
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

      <StudioMemos initialMemos={initialMemos} dbConnected={dbConnected} />
    </div>
  );
}
