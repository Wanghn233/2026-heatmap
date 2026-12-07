import { asc, eq, isNotNull } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { dailyMeta, dailyTasks, memos, stages } from "@/db/schema";
import {
  StudioHeatmap,
  type HeatmapMemoItem,
  type HeatmapTaskItem,
} from "@/components/studio-heatmap";
import {
  DEMO_DAILY_TASKS,
  DEMO_DAY_EMOJIS,
  DEMO_MEMOS,
} from "@/lib/demo-data";

export const dynamic = "force-dynamic";

export default async function StudioYearPage() {
  let dbConnected = false;
  let initialTasks: HeatmapTaskItem[] = DEMO_DAILY_TASKS;
  let initialEmojis: Record<string, string> = DEMO_DAY_EMOJIS;
  let initialMemos: HeatmapMemoItem[] = DEMO_MEMOS;

  if (isDatabaseConfigured()) {
    try {
      const db = getDb();
      const [dbTasks, dbMetas, dbMemos, dbStages] = await Promise.all([
        db
          .select()
          .from(dailyTasks)
          .orderBy(asc(dailyTasks.taskDate), asc(dailyTasks.sortOrder), asc(dailyTasks.id)),
        db.select().from(dailyMeta),
        db
          .select()
          .from(memos)
          .where(isNotNull(memos.memoDate)),
        db.select().from(stages),
      ]);

      const stageMap = new Map(dbStages.map((s) => [s.id, s.name]));
      const emojiMap: Record<string, string> = {};
      for (const m of dbMetas) {
        if (m.emoji) emojiMap[m.taskDate] = m.emoji;
      }

      dbConnected = true;
      initialTasks = dbTasks.map((t) => ({
        id: t.id,
        taskDate: t.taskDate,
        text: t.text,
        status: t.status,
        stageName: t.stageId ? (stageMap.get(t.stageId) ?? null) : null,
        memoId: t.memoId,
      }));
      initialEmojis = emojiMap;
      initialMemos = dbMemos
        .filter((m) => !m.isArchived)
        .map((m) => ({
          id: m.id,
          title: m.title,
          content: m.content,
          tags: m.tags,
          memoDate: m.memoDate,
        }));
    } catch {
      // Fallback to demo data when DB schema isn't pushed yet
    }
  }

  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
          年度热力图
        </h1>
        <p className="mt-1 text-[13px] text-muted">
          点击任意日期格子管理当日任务、图标与关联备忘
        </p>
      </div>

      <StudioHeatmap
        initialTasks={initialTasks}
        initialMemos={initialMemos}
        initialEmojis={initialEmojis}
        dbConnected={dbConnected}
      />
    </div>
  );
}
