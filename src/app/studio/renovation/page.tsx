import { Suspense } from "react";
import { asc, desc, inArray } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { ensureDefaultRooms, ensureDefaultStages } from "@/db/defaults";
import {
  checklists,
  diaryEntries,
  expenses,
  mediaAssets,
  rooms,
  stages,
  vendorQuotes,
} from "@/db/schema";
import {
  RenovationWorkspace,
  type ChecklistItem,
  type ExpenseItem,
  type QuoteItem,
} from "@/components/renovation-workspace";
import type { DiaryItem } from "@/components/diary-manager";
import type { GanttStageItem } from "@/components/gantt-chart";
import type { ManagedRoom } from "@/components/room-manager-sheet";
import { getPublicAssetUrl } from "@/lib/r2";
import {
  DEMO_CHECKLISTS,
  DEMO_DIARIES,
  DEMO_EXPENSES,
  DEMO_QUOTES,
  DEMO_STAGES,
} from "@/lib/demo-data";

export const dynamic = "force-dynamic";

export default async function StudioRenovationPage() {
  let dbConnected = false;
  let initialDiaries: DiaryItem[] = DEMO_DIARIES.map((d) => ({
    ...d,
    roomId: null,
    images: d.images.map((img, i) => ({ id: i + 1, ...img })),
  }));
  let initialStages: GanttStageItem[] = DEMO_STAGES;
  let initialRooms: ManagedRoom[] = [
    { id: 1, name: "全屋" },
    { id: 2, name: "客厅" },
    { id: 3, name: "阳台" },
    { id: 4, name: "厨房" },
  ];
  let initialExpenses: ExpenseItem[] = DEMO_EXPENSES.map((e) => ({
    ...e,
    notes: null,
  }));
  let initialChecklists: ChecklistItem[] = DEMO_CHECKLISTS.map((c) => ({
    ...c,
    stageId: 1,
    notes: c.notes ?? null,
  }));
  let initialQuotes: QuoteItem[] = DEMO_QUOTES.map((q) => ({
    id: q.id,
    category: q.category,
    vendorName: q.vendorName,
    contactInfo: null,
    quotedAmount: q.quotedAmount,
    specsText: q.specs,
    prosCons: null,
    status: q.status,
  }));

  if (isDatabaseConfigured()) {
    try {
      const db = getDb();
      let [dbDiaries, dbStages, dbRooms, dbExpenses, dbChecklists, dbQuotes] =
        await Promise.all([
          db
            .select()
            .from(diaryEntries)
            .orderBy(desc(diaryEntries.entryDate), desc(diaryEntries.id))
            .limit(100),
          db
            .select()
            .from(stages)
            .orderBy(asc(stages.sortOrder), asc(stages.id)),
          db.select().from(rooms).orderBy(asc(rooms.sortOrder), asc(rooms.id)),
          db
            .select()
            .from(expenses)
            .orderBy(desc(expenses.updatedAt), desc(expenses.id)),
          db
            .select()
            .from(checklists)
            .orderBy(asc(checklists.stageId), asc(checklists.sortOrder), asc(checklists.id)),
          db
            .select()
            .from(vendorQuotes)
            .orderBy(desc(vendorQuotes.updatedAt), desc(vendorQuotes.id)),
        ]);

      if (dbRooms.length === 0) {
        await ensureDefaultRooms();
        dbRooms = await db
          .select()
          .from(rooms)
          .orderBy(asc(rooms.sortOrder), asc(rooms.id));
      }
      if (dbStages.length === 0) {
        await ensureDefaultStages();
        dbStages = await db
          .select()
          .from(stages)
          .orderBy(asc(stages.sortOrder), asc(stages.id));
      }

      const diaryIds = dbDiaries.map((d) => d.id);
      const attachedMedia =
        diaryIds.length > 0
          ? await db
              .select()
              .from(mediaAssets)
              .where(inArray(mediaAssets.diaryId, diaryIds))
          : [];

      const stageMap = new Map(dbStages.map((s) => [s.id, s.name]));
      const roomMap = new Map(dbRooms.map((r) => [r.id, r.name]));
      const mediaByDiary = new Map<
        number,
        {
          id: number;
          url: string;
          caption: string;
          width: number | null;
          height: number | null;
        }[]
      >();
      for (const m of attachedMedia) {
        if (!m.diaryId) continue;
        const list = mediaByDiary.get(m.diaryId) ?? [];
        list.push({
          id: m.id,
          url:
            m.bucketType === "public"
              ? getPublicAssetUrl(m.objectKey)
              : `/api/media/${m.id}/signed-url?raw=1`,
          caption: m.caption ?? "",
          width: m.width,
          height: m.height,
        });
        mediaByDiary.set(m.diaryId, list);
      }

      dbConnected = true;
      initialStages = dbStages;
      initialRooms = dbRooms.map((r) => ({
        id: r.id,
        name: r.name,
        areaSqm: r.areaSqm,
      }));
      initialDiaries = dbDiaries.map((e) => ({
        id: e.id,
        title: e.title,
        content: e.content,
        entryDate: e.entryDate,
        stageId: e.stageId,
        stageName: e.stageId ? (stageMap.get(e.stageId) ?? "施工记录") : "施工记录",
        roomId: e.roomId,
        roomName: e.roomId ? (roomMap.get(e.roomId) ?? "全屋") : "全屋",
        locationName: e.locationName,
        locationLat: e.locationLat,
        locationLng: e.locationLng,
        isPublic: e.isPublic,
        images: mediaByDiary.get(e.id) ?? [],
      }));
      initialExpenses = dbExpenses.map((e) => ({
        id: e.id,
        title: e.title,
        category: e.category,
        budgetAmount: Number(e.budgetAmount),
        paidAmount: Number(e.paidAmount),
        pendingAmount: Number(e.pendingAmount),
        paymentStatus: e.paymentStatus,
        vendorName: e.vendorName,
        notes: e.notes,
      }));
      initialChecklists = dbChecklists.map((c) => ({
        id: c.id,
        stageId: c.stageId,
        stageName: stageMap.get(c.stageId) ?? "未分组",
        title: c.title,
        status: c.status,
        notes: c.notes,
      }));
      initialQuotes = dbQuotes.map((q) => ({
        id: q.id,
        category: q.category,
        vendorName: q.vendorName,
        contactInfo: q.contactInfo,
        quotedAmount: q.quotedAmount != null ? Number(q.quotedAmount) : null,
        specsText:
          ((q.specs as Record<string, unknown> | null)?.summary as string) ?? "",
        prosCons: q.prosCons,
        status: q.status,
      }));
    } catch {
      // Fallback gracefully when DB schema isn't pushed yet
    }
  }

  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-hairline bg-surface p-6 text-[13px] text-muted">
          加载中...
        </div>
      }
    >
      <RenovationWorkspace
        initialDiaries={initialDiaries}
        initialStages={initialStages}
        initialRooms={initialRooms}
        initialExpenses={initialExpenses}
        initialChecklists={initialChecklists}
        initialQuotes={initialQuotes}
        dbConnected={dbConnected}
      />
    </Suspense>
  );
}
