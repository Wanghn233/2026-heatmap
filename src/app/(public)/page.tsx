import Link from "next/link";
import { redirect } from "next/navigation";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { ArrowRight } from "lucide-react";
import { getDb, isDatabaseConfigured } from "@/db";
import { diaryEntries, mediaAssets, rooms, stages } from "@/db/schema";
import { PublicDiaryFeed } from "@/components/public-diary-feed";
import { isAdminAuthenticated } from "@/lib/auth";
import { getPublicAssetUrl } from "@/lib/r2";
import {
  DEMO_DIARIES,
  DEMO_STAGES,
  type DemoDiary,
} from "@/lib/demo-data";

export const dynamic = "force-dynamic";

function calcDaysSinceStart(): number {
  const start = process.env.NEXT_PUBLIC_START_DATE || "2026-11-10";
  const startMs = Date.parse(`${start}T00:00:00+08:00`);
  if (!Number.isFinite(startMs)) return 1;
  const diffDays = Math.floor((Date.now() - startMs) / 86400000) + 1;
  return Math.max(diffDays, 1);
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const params = await searchParams;
  if (params.view !== "public" && (await isAdminAuthenticated())) {
    redirect("/studio/year");
  }

  const dbReady = isDatabaseConfigured();
  const days = calcDaysSinceStart();

  let activeStageName =
    DEMO_STAGES.find((s) => s.status === "in_progress")?.name ?? "水电改造与验收";
  let overallProgress = Math.round(
    DEMO_STAGES.reduce((sum, s) => sum + s.progress, 0) / DEMO_STAGES.length,
  );
  let delayedCount = DEMO_STAGES.filter((s) => s.status === "delayed").length;
  let feedDiaries: DemoDiary[] = DEMO_DIARIES;

  if (dbReady) {
    try {
      const db = getDb();
      const [publicStages, allRooms, entries] = await Promise.all([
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
          .orderBy(desc(diaryEntries.entryDate), desc(diaryEntries.id))
          .limit(30),
      ]);

      const diaryIds = entries.map((e) => e.id);
      const attachedMedia =
        diaryIds.length > 0
          ? await db
              .select()
              .from(mediaAssets)
              .where(inArray(mediaAssets.diaryId, diaryIds))
          : [];

      const roomMap = new Map(allRooms.map((r) => [r.id, r.name]));
      const mediaByDiary = new Map<number, { url: string; caption: string }[]>();
      for (const m of attachedMedia) {
        if (!m.diaryId || !m.isPublic || m.bucketType !== "public") continue;
        const list = mediaByDiary.get(m.diaryId) ?? [];
        list.push({
          url: getPublicAssetUrl(m.objectKey),
          caption: m.caption ?? "",
        });
        mediaByDiary.set(m.diaryId, list);
      }

      if (publicStages.length > 0 || entries.length > 0) {
        const active =
          publicStages.find((s) => s.status === "in_progress") ??
          publicStages[0];
        activeStageName = active?.name ?? "准备开工";
        overallProgress =
          publicStages.length > 0
            ? Math.round(
                publicStages.reduce((sum, s) => sum + s.progress, 0) /
                  publicStages.length,
              )
            : 0;
        delayedCount = publicStages.filter(
          (s) => s.status === "delayed",
        ).length;
        feedDiaries = entries.map((e) => ({
          id: e.id,
          title: e.title,
          content: e.content,
          entryDate: e.entryDate,
          stageId: e.stageId ?? 0,
          stageName:
            publicStages.find((s) => s.id === e.stageId)?.name ?? "施工记录",
          roomName: e.roomId ? (roomMap.get(e.roomId) ?? "全屋") : "全屋",
          locationName: e.locationName,
          images: mediaByDiary.get(e.id) ?? [],
          isPublic: e.isPublic,
        }));
      }
    } catch {
      // Fallback gracefully when DB schema isn't pushed yet
    }
  }

  return (
    <div className="space-y-7">
      <section aria-label="装修进度概览">
        <Link
          href="/schedule"
          className="block rounded-xl border border-hairline bg-surface p-4 transition-colors duration-150 hover:border-accent/60 md:p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.025em] text-ink md:text-[26px]">
                {activeStageName}
              </h1>
              <p className="mt-1.5 text-[13px] text-muted tabular-nums">
                开工第 {days} 天 · 总进度 {overallProgress}%
                {delayedCount > 0 ? ` · ${delayedCount} 项排期微延` : ""}
              </p>
            </div>
            <span className="mt-1 inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-accent">
              <span>甘特排期</span>
              <ArrowRight className="h-4 w-4" />
            </span>
          </div>

          <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-subtle">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ width: `${Math.max(overallProgress, 4)}%` }}
            />
          </div>
        </Link>
      </section>

      <section className="space-y-4">
        <div className="flex items-baseline justify-between border-b border-hairline pb-3">
          <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-ink">
            施工日记
          </h2>
          <span className="text-[13px] text-muted tabular-nums">
            共 {feedDiaries.length} 篇
          </span>
        </div>

        <PublicDiaryFeed diaries={feedDiaries} />
      </section>
    </div>
  );
}
