import { and, desc, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { mediaAssets, memos } from "@/db/schema";
import { getSessionUser, isAdminAuthenticated } from "@/lib/auth";
import { loadInteractionsForTargets } from "@/lib/interactions";
import { applyPetAction } from "@/lib/pet";
import { getPublicAssetUrl } from "@/lib/r2";

const createMemoSchema = z.object({
  title: z.string().trim().max(120).nullable().optional(),
  content: z.string().trim().min(1, "请输入备忘内容"),
  tags: z.array(z.string().trim().min(1)).optional(),
  memoDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .or(z.literal("")),
  locationName: z.string().trim().max(120).nullable().optional(),
  locationLat: z.number().min(-90).max(90).nullable().optional(),
  locationLng: z.number().min(-180).max(180).nullable().optional(),
  isPinned: z.boolean().default(false),
  isPublic: z.boolean().default(false),
  mediaIds: z.array(z.number().int().positive()).optional(),
});

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ memos: [], dbReady: false });
  }

  try {
    const authed = await isAdminAuthenticated();
    const db = getDb();
    const rows = authed
      ? await db
          .select()
          .from(memos)
          .where(eq(memos.isArchived, false))
          .orderBy(desc(memos.isPinned), desc(memos.updatedAt))
          .limit(200)
      : await db
          .select()
          .from(memos)
          .where(and(eq(memos.isPublic, true), eq(memos.isArchived, false)))
          .orderBy(desc(memos.isPinned), desc(memos.updatedAt))
          .limit(200);

    const memoIds = rows.map((m) => m.id);
    const attached =
      memoIds.length > 0
        ? await db
            .select()
            .from(mediaAssets)
            .where(inArray(mediaAssets.memoId, memoIds))
        : [];

    const imagesByMemo = new Map<number, { id: number; url: string }[]>();
    for (const a of attached) {
      if (!a.memoId) continue;
      if (!authed && !a.isPublic) continue;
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

    const { reactionsByTarget, commentsByTarget } = authed
      ? await loadInteractionsForTargets("memo", memoIds)
      : { reactionsByTarget: new Map(), commentsByTarget: new Map() };

    return NextResponse.json({
      memos: rows.map((m) =>
        authed
          ? {
              ...m,
              images: imagesByMemo.get(m.id) ?? [],
              reactions: reactionsByTarget.get(m.id) ?? [],
              comments: commentsByTarget.get(m.id) ?? [],
            }
          : {
              id: m.id,
              title: m.title,
              content: m.content,
              tags: m.tags,
              memoDate: m.memoDate,
              locationName: m.locationName,
              isPinned: m.isPinned,
              isPublic: m.isPublic,
              createdAt: m.createdAt,
              updatedAt: m.updatedAt,
              images: imagesByMemo.get(m.id) ?? [],
            },
      ),
      dbReady: true,
    });
  } catch (error) {
    console.error("Memos GET error:", error);
    return NextResponse.json({ error: "读取备忘录失败" }, { status: 500 });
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
    const parsed = createMemoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const d = parsed.data;
    const db = getDb();
    const [created] = await db
      .insert(memos)
      .values({
        title: d.title || null,
        content: d.content,
        tags: d.tags ?? [],
        memoDate: d.memoDate && d.memoDate.trim() ? d.memoDate.trim() : null,
        locationName: d.locationName || null,
        locationLat: d.locationLat ?? null,
        locationLng: d.locationLng ?? null,
        authorId: user.userId,
        isPinned: d.isPinned,
        isPublic: d.isPublic,
      })
      .returning();

    const ids = d.mediaIds ?? [];
    if (ids.length > 0) {
      await db
        .update(mediaAssets)
        .set({ memoId: created.id })
        .where(inArray(mediaAssets.id, ids));
    }

    await applyPetAction({
      userId: user.userId,
      action: "memo",
    }).catch((err) => console.error("Pet memo hook error:", err));

    return NextResponse.json(
      {
        memo: {
          ...created,
          images: ids.map((id) => ({
            id,
            url: `/api/media/${id}/signed-url?raw=1`,
          })),
          reactions: [],
          comments: [],
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Memos POST error:", error);
    return NextResponse.json({ error: "保存备忘录失败" }, { status: 500 });
  }
}
