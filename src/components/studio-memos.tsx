"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Globe,
  ImagePlus,
  Lock,
  MapPin,
  Pin,
  Search,
  Trash2,
} from "lucide-react";
import { ImageLightbox, type LightboxImage } from "@/components/image-lightbox";
import { LocationPicker, type GeoCoords } from "@/components/location-picker";
import {
  MultiPhotoPicker,
  commitPhotoDrafts,
  createLocalPhotoItems,
  revokeLocalPhotoItems,
  type PhotoDraftItem,
} from "@/components/multi-photo-picker";
import { SocialBar } from "@/components/social-bar";
import { useStudioUser } from "@/components/studio-user-context";
import type { CommentItem, ReactionItem } from "@/lib/interactions";
import { readLocalCache, writeLocalCache } from "@/lib/local-cache";
import { consumePendingShareHandoff } from "@/lib/share-target";

export type MemoItem = {
  id: number;
  title?: string | null;
  content: string;
  tags: string[];
  memoDate: string | null;
  locationName?: string | null;
  locationLat?: number | null;
  locationLng?: number | null;
  isPinned: boolean;
  isPublic: boolean;
  updatedAt: string;
  images?: { id: number; url: string }[];
  reactions?: ReactionItem[];
  comments?: CommentItem[];
};

function getLocalTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(ymd: string, days: number): string {
  const ts = Date.parse(`${ymd}T00:00:00Z`) + days * 86400000;
  const d = new Date(ts);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export function StudioMemos({
  initialMemos = [],
  currentUserId: propUserId,
  user1Name: propUser1Name,
  user2Name: propUser2Name,
  dbConnected = true,
}: {
  initialMemos?: MemoItem[];
  currentUserId?: "user1" | "user2";
  user1Name?: string;
  user2Name?: string;
  dbConnected?: boolean;
}) {
  const studioUser = useStudioUser();
  const currentUserId = propUserId ?? studioUser.currentUserId;
  const user1Name = propUser1Name ?? studioUser.user1Name;
  const user2Name = propUser2Name ?? studioUser.user2Name;

  const [todayStr, setTodayStr] = useState("2026-12-07");
  const [memos, setMemos] = useState<MemoItem[]>(initialMemos);
  const [hydrated, setHydrated] = useState(initialMemos.length > 0);
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string>("全部");

  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [draftDate, setDraftDate] = useState<string | null>(null);
  const [draftLocation, setDraftLocation] = useState("");
  const [draftCoords, setDraftCoords] = useState<GeoCoords | null>(null);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [draftPinned, setDraftPinned] = useState(false);
  const [draftPhotos, setDraftPhotos] = useState<PhotoDraftItem[]>([]);
  const [showPhotoPicker, setShowPhotoPicker] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{
    images: LightboxImage[];
    index: number;
  } | null>(null);

  useEffect(() => {
    setTodayStr(getLocalTodayYmd());
    const cached = readLocalCache<MemoItem[]>("memos");
    if (cached) {
      if (cached.length > 0) setMemos(cached);
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    const shared = consumePendingShareHandoff("memo");
    if (!shared) return;
    if (shared.files.length > 0) {
      setShowPhotoPicker(true);
      const items = createLocalPhotoItems(shared.files.slice(0, 9));
      setDraftPhotos((prev) => [...prev, ...items].slice(0, 9));
    }
    if (shared.title) {
      setDraftTitle((prev) => (prev.trim() ? prev : shared.title));
    }
    const sharedBody = [shared.text, shared.url]
      .filter(Boolean)
      .join("\n")
      .trim();
    if (sharedBody) {
      setDraftContent((prev) => (prev.trim() ? prev : sharedBody));
    } else if (shared.files.length > 0) {
      setDraftContent((prev) => (prev.trim() ? prev : "#相册分享"));
    }
  }, []);

  useEffect(() => {
    if (dbConnected && memos.length > 0) {
      writeLocalCache("memos", memos);
    }
  }, [dbConnected, memos]);

  useEffect(() => {
    if (!dbConnected) {
      setHydrated(true);
      return;
    }
    const syncLatest = async () => {
      try {
        const res = await fetch("/api/memos", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (data.dbReady && Array.isArray(data.memos)) {
          const normalized: MemoItem[] = data.memos.map(
            (m: MemoItem & { updatedAt?: string }) => ({
              ...m,
              updatedAt: String(m.updatedAt ?? "").slice(0, 10),
            }),
          );
          setMemos((prev) =>
            JSON.stringify(prev) === JSON.stringify(normalized)
              ? prev
              : normalized,
          );
          writeLocalCache("memos", normalized);
        }
      } catch {
        // Ignore offline errors
      } finally {
        setHydrated(true);
      }
    };
    syncLatest();
    const onVisible = () => {
      if (document.visibilityState === "visible") syncLatest();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [dbConnected]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    memos.forEach((m) => m.tags.forEach((t) => set.add(t)));
    return ["全部", ...Array.from(set)];
  }, [memos]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return memos
      .filter((m) => {
        if (activeTag !== "全部" && !m.tags.includes(activeTag)) return false;
        if (!q) return true;
        return (
          (m.title ?? "").toLowerCase().includes(q) ||
          m.content.toLowerCase().includes(q) ||
          m.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => Number(b.isPinned) - Number(a.isPinned));
  }, [memos, query, activeTag]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = draftContent.trim();
    if (!content) return;

    const extractedTags = Array.from(content.matchAll(/#([^\s#]+)/g)).map(
      (m) => m[1],
    );
    const finalTags = extractedTags.length > 0 ? extractedTags : ["随手记"];

    setSaving(true);
    setError(null);
    try {
      const { mediaIds } = await commitPhotoDrafts(
        draftPhotos,
        {
          preset: "diary",
          category: "memo_image",
          isPublic: false,
        },
        (done, total) => setUploadProgress(`上传照片 ${done}/${total}...`),
      );
      setUploadProgress(null);

      if (dbConnected) {
        const res = await fetch("/api/memos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: draftTitle.trim() || null,
            content,
            tags: finalTags,
            memoDate: draftDate,
            locationName: draftLocation.trim() || null,
            locationLat: draftCoords?.lat ?? null,
            locationLng: draftCoords?.lng ?? null,
            isPinned: draftPinned,
            isPublic: false,
            mediaIds,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error || "保存失败");
          setSaving(false);
          return;
        }
        if (data.memo) {
          setMemos((prev) => [
            {
              ...data.memo,
              updatedAt: String(data.memo.updatedAt ?? todayStr).slice(0, 10),
            },
            ...prev,
          ]);
        }
      } else {
        setMemos((prev) => [
          {
            id: Date.now(),
            title: draftTitle.trim() || null,
            content,
            tags: finalTags,
            memoDate: draftDate,
            locationName: draftLocation.trim() || null,
            isPinned: draftPinned,
            isPublic: false,
            updatedAt: todayStr,
            images: [],
          },
          ...prev,
        ]);
      }

      revokeLocalPhotoItems(draftPhotos);
      setDraftTitle("");
      setDraftContent("");
      setDraftDate(null);
      setDraftLocation("");
      setDraftCoords(null);
      setShowLocationPicker(false);
      setDraftPinned(false);
      setDraftPhotos([]);
      setShowPhotoPicker(false);
    } catch (err) {
      setUploadProgress(null);
      setError(err instanceof Error ? err.message : "网络异常，请稍后重试");
    } finally {
      setSaving(false);
    }
  };

  const patchMemo = async (id: number, patch: Partial<MemoItem>) => {
    setMemos((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    );
    if (dbConnected) {
      await fetch(`/api/memos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      }).catch(() => {});
    }
  };

  const deleteMemo = async (id: number) => {
    if (!window.confirm("确定删除这条备忘录吗？")) return;
    setMemos((prev) => prev.filter((m) => m.id !== id));
    if (dbConnected) {
      await fetch(`/api/memos/${id}`, { method: "DELETE" }).catch(() => {});
    }
  };

  const tomorrow = addDays(todayStr, 1);
  const nextWeek = addDays(todayStr, 6);

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSave}
        autoComplete="off"
        className="rounded-xl border border-hairline bg-surface p-4"
      >
        <input
          type="text"
          autoComplete="off"
          data-form-type="other"
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
          placeholder="标题（可选）"
          className="w-full bg-transparent text-[16px] font-medium text-ink outline-none placeholder:text-muted/70"
        />
        <textarea
          rows={3}
          value={draftContent}
          onChange={(e) => setDraftContent(e.target.value)}
          placeholder="写点什么... 支持 #标签"
          className="mt-2 w-full resize-none bg-transparent text-[16px] text-ink outline-none placeholder:text-muted/70"
        />

        {(showPhotoPicker || draftPhotos.length > 0) && (
          <div className="mt-3">
            <MultiPhotoPicker
              items={draftPhotos}
              onChange={setDraftPhotos}
              maxCount={9}
              disabled={saving}
              compact
            />
          </div>
        )}

        {(showLocationPicker || draftLocation) && (
          <div className="mt-3">
            <LocationPicker
              value={draftLocation}
              onChange={setDraftLocation}
              onCoordsChange={setDraftCoords}
              disabled={saving}
              placeholder="所在位置"
            />
          </div>
        )}

        {error && (
          <p role="alert" className="mt-2 text-[13px] font-medium text-warn">
            {error}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: "今天", value: todayStr },
              { label: "明天", value: tomorrow },
              { label: "6天后", value: nextWeek },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() =>
                  setDraftDate(draftDate === opt.value ? null : opt.value)
                }
                className={`h-8 rounded-md border px-2.5 text-[13px] transition-colors duration-150 ${
                  draftDate === opt.value
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-hairline bg-canvas text-muted hover:text-ink"
                }`}
              >
                {opt.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setDraftPinned((v) => !v)}
              className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[13px] transition-colors duration-150 ${
                draftPinned
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-hairline bg-canvas text-muted hover:text-ink"
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
              <span>置顶</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPhotoPicker((v) => !v)}
              aria-label="添加照片"
              className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[13px] transition-colors duration-150 ${
                showPhotoPicker || draftPhotos.length > 0
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-hairline bg-canvas text-muted hover:text-ink"
              }`}
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>图片</span>
            </button>
            <button
              type="button"
              onClick={() => setShowLocationPicker((v) => !v)}
              aria-label="添加位置"
              className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[13px] transition-colors duration-150 ${
                showLocationPicker || draftLocation
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-hairline bg-canvas text-muted hover:text-ink"
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>位置</span>
            </button>
          </div>

          <button
            type="submit"
            disabled={saving || !draftContent.trim()}
            className="h-9 shrink-0 whitespace-nowrap rounded-lg bg-accent px-4 text-[13px] font-medium text-white transition-opacity duration-150 disabled:opacity-40"
          >
            {uploadProgress ?? (saving ? "保存中..." : "保存备忘")}
          </button>
        </div>
      </form>

      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            autoComplete="off"
            data-form-type="other"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索备忘录、色号、知识点..."
            className="h-11 w-full rounded-lg border border-hairline bg-surface pr-3 pl-10 text-[16px] text-ink outline-none focus:border-accent"
          />
        </div>

        <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
          {allTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setActiveTag(tag)}
              className={`h-9 shrink-0 rounded-lg border px-3 text-[13px] font-medium transition-colors duration-150 ${
                activeTag === tag
                  ? "border-accent bg-accent text-white"
                  : "border-hairline bg-surface text-muted hover:text-ink"
              }`}
            >
              {tag === "全部" ? "全部" : `#${tag}`}
            </button>
          ))}
        </div>
      </div>

      {!hydrated ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="space-y-2.5 rounded-xl border border-hairline bg-surface p-4"
            >
              <div className="h-4 w-1/3 animate-pulse rounded bg-subtle" />
              <div className="h-3.5 w-full animate-pulse rounded bg-subtle" />
              <div className="h-3.5 w-2/3 animate-pulse rounded bg-subtle" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-surface p-8 text-center text-[13px] text-muted">
          暂无匹配的备忘录
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((memo) => (
            <article
              key={memo.id}
              className="rounded-xl border border-hairline bg-surface p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  {memo.title && (
                    <h2 className="text-[16px] font-semibold text-ink">
                      {memo.title}
                    </h2>
                  )}
                  <p className="mt-1.5 whitespace-pre-line text-[15px] text-muted">
                    {memo.content}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      patchMemo(memo.id, { isPinned: !memo.isPinned })
                    }
                    aria-label={memo.isPinned ? "取消置顶" : "置顶"}
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 ${
                      memo.isPinned
                        ? "bg-accent-soft text-accent"
                        : "text-muted hover:bg-subtle hover:text-ink"
                    }`}
                  >
                    <Pin className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteMemo(memo.id)}
                    aria-label="删除备忘录"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-subtle hover:text-warn"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {memo.images && memo.images.length > 0 && (
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {memo.images.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() =>
                        setLightbox({
                          images: (memo.images ?? []).map((i) => ({
                            url: i.url,
                            caption: memo.title || undefined,
                          })),
                          index: idx,
                        })
                      }
                      aria-label="查看大图"
                      className="block w-full cursor-zoom-in overflow-hidden rounded-lg border border-hairline bg-subtle"
                    >
                      <img
                        src={img.url}
                        alt=""
                        className="aspect-square w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}

              {memo.locationName && (
                <p className="mt-2.5 inline-flex items-center gap-1 text-[13px] text-muted">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
                  <span className="truncate">{memo.locationName}</span>
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2.5 text-[13px] text-muted">
                <div className="flex flex-wrap items-center gap-3">
                  <span>{memo.tags.map((t) => `#${t}`).join("  ")}</span>
                  <button
                    type="button"
                    onClick={() =>
                      patchMemo(memo.id, { isPublic: !memo.isPublic })
                    }
                    className="inline-flex items-center gap-1 hover:text-ink"
                  >
                    {memo.isPublic ? (
                      <>
                        <Globe className="h-3.5 w-3.5 text-done" />
                        <span>公开</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" />
                        <span>私密</span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    patchMemo(memo.id, {
                      memoDate: memo.memoDate ? null : todayStr,
                    })
                  }
                  className={`inline-flex items-center gap-1 font-medium tabular-nums ${
                    memo.memoDate ? "text-accent" : "text-muted hover:text-ink"
                  }`}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span>
                    {memo.memoDate ? `热力图 ${memo.memoDate}` : "关联今天"}
                  </span>
                </button>
              </div>

              <SocialBar
                targetType="memo"
                targetId={memo.id}
                initialReactions={memo.reactions}
                initialComments={memo.comments}
                currentUserId={currentUserId}
                user1Name={user1Name}
                user2Name={user2Name}
                dbConnected={dbConnected}
                onReactionsChange={(next) =>
                  setMemos((prev) =>
                    prev.map((m) =>
                      m.id === memo.id ? { ...m, reactions: next } : m,
                    ),
                  )
                }
                onCommentsChange={(next) =>
                  setMemos((prev) =>
                    prev.map((m) =>
                      m.id === memo.id ? { ...m, comments: next } : m,
                    ),
                  )
                }
              />
            </article>
          ))}
        </div>
      )}

      <ImageLightbox
        images={lightbox?.images ?? []}
        index={lightbox?.index ?? null}
        onClose={() => setLightbox(null)}
        onIndexChange={(next) =>
          setLightbox((prev) => (prev ? { ...prev, index: next } : null))
        }
      />
    </div>
  );
}
