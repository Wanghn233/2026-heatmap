import { and, desc, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { mediaAssets, rooms, stages } from "@/db/schema";
import { getPublicAssetUrl } from "@/lib/r2";
import { DEMO_GALLERY } from "@/lib/demo-data";

export const dynamic = "force-dynamic";

export default async function PublicGalleryPage() {
  let galleryItems = DEMO_GALLERY;

  if (isDatabaseConfigured()) {
    try {
      const db = getDb();
      const [assets, allStages, allRooms] = await Promise.all([
        db
          .select()
          .from(mediaAssets)
          .where(
            and(
              eq(mediaAssets.isPublic, true),
              eq(mediaAssets.bucketType, "public"),
              eq(mediaAssets.category, "site_photo"),
            ),
          )
          .orderBy(desc(mediaAssets.createdAt))
          .limit(60),
        db.select().from(stages),
        db.select().from(rooms),
      ]);

      if (assets.length > 0) {
        const stageMap = new Map(allStages.map((s) => [s.id, s.name]));
        const roomMap = new Map(allRooms.map((r) => [r.id, r.name]));
        galleryItems = assets.map((a) => ({
          id: a.id,
          url: getPublicAssetUrl(a.objectKey),
          caption: a.caption || "现场施工记录",
          stageName: a.stageId ? (stageMap.get(a.stageId) ?? "施工记录") : "施工记录",
          roomName: a.roomId ? (roomMap.get(a.roomId) ?? "全屋") : "全屋",
          date: a.createdAt.toISOString().slice(0, 10),
        }));
      }
    } catch {
      // Fallback gracefully
    }
  }

  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink md:text-[26px]">
          公开施工图库
        </h1>
        <p className="mt-1 text-[13px] text-muted tabular-nums">
          共 {galleryItems.length} 张现场与图纸记录
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {galleryItems.map((item) => (
          <figure
            key={item.id}
            className="overflow-hidden rounded-xl border border-hairline bg-surface"
          >
            <img
              src={item.url}
              alt={item.caption}
              className="aspect-[16/10] w-full border-b border-hairline bg-subtle object-cover"
            />
            <figcaption className="p-3.5">
              <p className="text-[15px] font-medium text-ink">{item.caption}</p>
              <p className="mt-1 text-[13px] text-muted tabular-nums">
                {item.date} · {item.stageName} · {item.roomName}
              </p>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
