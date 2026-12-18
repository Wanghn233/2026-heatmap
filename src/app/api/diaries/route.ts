import { desc, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { diaryEntries, mediaAssets, rooms, stages } from "@/db/schema";
import { getSessionUser, isAdminAuthenticated } from "@/lib/auth";
import { applyPetAction } from "@/lib/pet";
import { getPublicAssetUrl } from "@/lib/r2";

const createDiarySchema = z.object({
  title: z.string().trim().min(1, "请输入日记标题").max(120),
  content: z.string().trim().min(1, "请输入日记正文"),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式应为 YYYY-MM-DD"),
  stageId: z.number().int().positive().nullable().optional(),
  roomId: z.number().int().positive().nullable().optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
  locationName: z.string().trim().max(120).nullable().optional(),
  locationLat: z.number().min(-90).max(90).nullable().optional(),
  locationLng: z.number().min(-180).max(180).nullable().optional(),
  isPublic: z.boolean().default(false),
  mediaIds: z.array(z.number().int().positive()).optional(),
});

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ diaries: [], dbReady: false });
  }

  try {
    const authed = await isAdminAuthenticated();
    const db = getDb();

    const [entries, allStages, allRooms] = await Promise.all([
      authed
        ? db
            .select()
            .from(diaryEntries)
            .orderBy(desc(diaryEntries.entryDate), desc(diaryEntries.id))
            .limit(100)
        : db
            .select()
            .from(diaryEntries)
            .where(eq(diaryEntries.isPublic, true))
            .orderBy(desc(diaryEntries.entryDate), desc(diaryEntries.id))
            .limit(100),
      db.select().from(stages),
      db.select().from(rooms),
    ]);

    const diaryIds = entries.map((e) => e.id);
    const attachedMedia =
      diaryIds.length > 0
        ? await db
            .select()
            .from(mediaAssets)
            .where(inArray(mediaAssets.diaryId, diaryIds))
        : [];

    const stageMap = new Map(allStages.map((s) => [s.id, s.name]));
    const roomMap = new Map(allRooms.map((r) => [r.id, r.name]));

    const mediaByDiary = new Map<
      number,
      { id: number; url: string; caption: string; width: number | null; height: number | null }[]
    >();
    for (const m of attachedMedia) {
      if (!m.diaryId) continue;
      if (!authed && !m.isPublic) continue;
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

    const diaries = entries.map((e) => ({
      id: e.id,
      title: e.title,
      content: e.content,
      entryDate: e.entryDate,
      stageId: e.stageId,
      stageName: e.stageId ? (stageMap.get(e.stageId) ?? "施工记录") : "施工记录",
      roomId: e.roomId,
      roomName: e.roomId ? (roomMap.get(e.roomId) ?? "全屋") : "全屋",
      tags: e.tags,
      locationName: e.locationName,
      ...(authed
        ? {
            locationLat: e.locationLat,
            locationLng: e.locationLng,
            authorId: e.authorId,
          }
        : {}),
      isPublic: e.isPublic,
      images: mediaByDiary.get(e.id) ?? [],
    }));

    return NextResponse.json({ diaries, dbReady: true });
  } catch (error) {
    console.error("Diaries GET error:", error);
    return NextResponse.json({ error: "读取施工日记失败" }, { status: 500 });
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
    const parsed = createDiarySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const db = getDb();
    const [created] = await db
      .insert(diaryEntries)
      .values({
        title: d.title,
        content: d.content,
        entryDate: d.entryDate,
        stageId: d.stageId ?? null,
        roomId: d.roomId ?? null,
        tags: d.tags ?? [],
        coverMediaId: d.mediaIds?.[0] ?? null,
        locationName: d.locationName || null,
        locationLat: d.locationLat ?? null,
        locationLng: d.locationLng ?? null,
        authorId: user.userId,
        isPublic: d.isPublic,
      })
      .returning();

    if (d.mediaIds && d.mediaIds.length > 0) {
      await db
        .update(mediaAssets)
        .set({
          diaryId: created.id,
          stageId: d.stageId ?? null,
          roomId: d.roomId ?? null,
        })
        .where(inArray(mediaAssets.id, d.mediaIds));
    }

    await applyPetAction({
      userId: user.userId,
      action: "diary",
    }).catch((err) => console.error("Pet diary hook error:", err));

    return NextResponse.json({ diary: created }, { status: 201 });
  } catch (error) {
    console.error("Diaries POST error:", error);
    return NextResponse.json({ error: "发布日记失败" }, { status: 500 });
  }
}
