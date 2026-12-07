import { asc, desc, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { diaryEntries, rooms, stages } from "@/db/schema";
import {
  GanttChart,
  type GanttStageItem,
  type LinkedDiaryRef,
} from "@/components/gantt-chart";
import { DEMO_DIARIES, DEMO_STAGES } from "@/lib/demo-data";

export const dynamic = "force-dynamic";

export default async function PublicSchedulePage() {
  let stageList: GanttStageItem[] = DEMO_STAGES;
  let diaryList: LinkedDiaryRef[] = DEMO_DIARIES;

  if (isDatabaseConfigured()) {
    try {
      const db = getDb();
      const [dbStages, dbRooms, dbDiaries] = await Promise.all([
        db
          .select()
          .from(stages)
          .where(eq(stages.isPublic, true))
          .orderBy(asc(stages.sortOrder), asc(stages.id)),
        db.select().from(rooms),
        db
          .select()
          .from(diaryEntries)
          .where(eq(diaryEntries.isPublic, true))
          .orderBy(desc(diaryEntries.entryDate)),
      ]);

      if (dbStages.length > 0) {
        const roomMap = new Map(dbRooms.map((r) => [r.id, r.name]));
        stageList = dbStages;
        diaryList = dbDiaries.map((d) => ({
          id: d.id,
          stageId: d.stageId,
          entryDate: d.entryDate,
          roomName: d.roomId ? (roomMap.get(d.roomId) ?? "全屋") : "全屋",
          title: d.title,
        }));
      }
    } catch {
      // Fallback gracefully when DB schema isn't pushed yet
    }
  }

  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink md:text-[26px]">
          装修工期甘特图
        </h1>
        <p className="mt-1 text-[13px] text-muted">
          单指横向滑动时间轴，点击任意工序条查看工期与关联施工日记
        </p>
      </div>

      <GanttChart stages={stageList} diaries={diaryList} />
    </div>
  );
}
