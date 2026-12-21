"use client";

import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  Globe,
  ImagePlus,
  Layers,
  Lock,
  MapPin,
  Pencil,
  Trash2,
  X,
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
import { consumePendingShareHandoff } from "@/lib/share-target";
import type { UploadedPhoto } from "@/lib/upload-client";

export type DiaryItem = {
  id: number;
  title: string;
  content: string;
  entryDate: string;
  stageId: number | null;
  stageName: string;
  roomId: number | null;
  roomName: string;
  locationName?: string | null;
  locationLat?: number | null;
  locationLng?: number | null;
  isPublic: boolean;
  images: UploadedPhoto[];
};

export type StageOption = {
  id: number;
  name: string;
};

export type RoomOption = {
  id: number;
  name: string;
};

const DRAFT_STORAGE_KEY = "renovation_diary_draft_v1";

function getLocalTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function DiaryManager({
  diaries,
  stages,
  rooms,
  autoOpenNew = false,
  loading = false,
  onChanged,
}: {
  diaries: DiaryItem[];
  stages: StageOption[];
  rooms: RoomOption[];
  autoOpenNew?: boolean;
  loading?: boolean;
  onChanged: () => Promise<void>;
}) {
  const [editing, setEditing] = useState<DiaryItem | null>(null);

  const [title, setTitle] = useState("");
  const [entryDate, setEntryDate] = useState(getLocalTodayYmd);
  const [stageId, setStageId] = useState<string>(
    stages[0] ? String(stages[0].id) : "",
  );
  const [roomId, setRoomId] = useState<string>(
    rooms[0] ? String(rooms[0].id) : "",
  );
  const [locationName, setLocationName] = useState("");
  const [locationCoords, setLocationCoords] = useState<GeoCoords | null>(null);
  const [content, setContent] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [photoItems, setPhotoItems] = useState<PhotoDraftItem[]>([]);

  const [showMeta, setShowMeta] = useState(false);
  const [showPhotos, setShowPhotos] = useState(false);
  const [showLocation, setShowLocation] = useState(false);

  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{
    images: LightboxImage[];
    index: number;
  } | null>(null);

  const formRef = useRef<HTMLFormElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  // Restore local draft on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const draft = JSON.parse(raw);
        if (draft.title) setTitle(draft.title);
        if (draft.content) setContent(draft.content);
        if (draft.entryDate) setEntryDate(draft.entryDate);
        if (draft.stageId !== undefined) setStageId(draft.stageId);
        if (draft.roomId !== undefined) setRoomId(draft.roomId);
        if (draft.locationName) {
          setLocationName(draft.locationName);
          setShowLocation(true);
        }
        if (typeof draft.isPublic === "boolean") setIsPublic(draft.isPublic);
      }
    } catch {
      // ignore corrupted draft
    }
  }, []);

  useEffect(() => {
    if (autoOpenNew) {
      titleInputRef.current?.focus();
    }
  }, [autoOpenNew]);

  useEffect(() => {
    const shared = consumePendingShareHandoff("diary");
    if (!shared) return;
    if (shared.files.length > 0) {
      setShowPhotos(true);
      const items = createLocalPhotoItems(shared.files.slice(0, 9));
      setPhotoItems((prev) => [...prev, ...items].slice(0, 9));
    }
    if (shared.title) {
      setTitle((prev) => (prev.trim() ? prev : shared.title));
    }
    const sharedBody = [shared.text, shared.url]
      .filter(Boolean)
      .join("\n")
      .trim();
    if (sharedBody) {
      setContent((prev) => (prev.trim() ? prev : sharedBody));
    }
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  useEffect(() => {
    if (editing) return;
    if (!title && !content) return;
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          title,
          content,
          entryDate,
          stageId,
          roomId,
          locationName,
          isPublic,
        }),
      );
    } catch {
      // ignore quota error
    }
  }, [editing, title, content, entryDate, stageId, roomId, locationName, isPublic]);

  const resetForm = () => {
    revokeLocalPhotoItems(photoItems);
    setEditing(null);
    setTitle("");
    setContent("");
    setEntryDate(getLocalTodayYmd());
    setStageId(stages[0] ? String(stages[0].id) : "");
    setRoomId(rooms[0] ? String(rooms[0].id) : "");
    setLocationName("");
    setLocationCoords(null);
    setIsPublic(false);
    setPhotoItems([]);
    setShowMeta(false);
    setShowPhotos(false);
    setShowLocation(false);
    setUploadProgress(null);
    setError(null);
  };

  const startEdit = (diary: DiaryItem) => {
    revokeLocalPhotoItems(photoItems);
    setEditing(diary);
    setError(null);
    setUploadProgress(null);
    setTitle(diary.title);
    setEntryDate(diary.entryDate);
    setStageId(diary.stageId ? String(diary.stageId) : "");
    setRoomId(diary.roomId ? String(diary.roomId) : "");
    setLocationName(diary.locationName ?? "");
    setLocationCoords(
      diary.locationLat != null && diary.locationLng != null
        ? { lat: diary.locationLat, lng: diary.locationLng }
        : null,
    );
    setContent(diary.content);
    setIsPublic(diary.isPublic);
    setPhotoItems(
      diary.images.map((img) => ({
        kind: "existing" as const,
        id: img.id,
        url: img.url,
      })),
    );
    setShowMeta(true);
    setShowPhotos(diary.images.length > 0);
    setShowLocation(Boolean(diary.locationName));
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError("请填写标题和正文内容");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const { mediaIds } = await commitPhotoDrafts(
        photoItems,
        {
          preset: "diary",
          category: "site_photo",
          isPublic,
          stageId: stageId ? Number(stageId) : null,
          roomId: roomId ? Number(roomId) : null,
        },
        (done, total) => setUploadProgress(`上传照片 ${done}/${total}...`),
      );

      setUploadProgress(null);

      const payload = {
        title: title.trim(),
        content: content.trim(),
        entryDate,
        stageId: stageId ? Number(stageId) : null,
        roomId: roomId ? Number(roomId) : null,
        locationName: locationName.trim() || null,
        locationLat: locationCoords?.lat ?? null,
        locationLng: locationCoords?.lng ?? null,
        isPublic,
        mediaIds,
      };

      const url = editing ? `/api/diaries/${editing.id}` : "/api/diaries";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "保存失败，请稍后重试");
        setSaving(false);
        return;
      }

      if (!editing) {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      }

      await onChanged();
      resetForm();
    } catch (err) {
      setUploadProgress(null);
      setError(
        err instanceof Error
          ? err.message
          : "网络异常，草稿已保存在本地，恢复网络后重试即可",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (diary: DiaryItem) => {
    if (!window.confirm(`确定删除日记「${diary.title}」吗？`)) return;

    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/diaries/${diary.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "删除失败");
        setDeleting(false);
        return;
      }
      if (editing?.id === diary.id) {
        resetForm();
      }
      await onChanged();
    } catch {
      setError("网络异常，删除失败");
    } finally {
      setDeleting(false);
    }
  };

  const selectedStageName =
    stages.find((s) => String(s.id) === stageId)?.name ?? "阶段";
  const selectedRoomName =
    rooms.find((r) => String(r.id) === roomId)?.name ?? "空间";

  return (
    <div className="space-y-5">
      {/* Inline composer card (Memos style) */}
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        autoComplete="off"
        className="rounded-xl border border-hairline bg-surface p-4"
      >
        {editing && (
          <div className="mb-3 flex items-center justify-between border-b border-hairline pb-2.5 text-[13px]">
            <span className="font-medium text-accent">
              正在编辑：{editing.title}
            </span>
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
              <span>取消编辑</span>
            </button>
          </div>
        )}

        <input
          ref={titleInputRef}
          type="text"
          autoComplete="off"
          data-form-type="other"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="日记标题，例如：水电交底完成，客厅点位微调"
          className="w-full bg-transparent text-[16px] font-medium text-ink outline-none placeholder:text-muted/70"
        />

        <textarea
          rows={4}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="记录今天的施工进展、尺寸确认、验收情况或踩坑提醒..."
          className="mt-2 w-full resize-none bg-transparent text-[16px] leading-relaxed text-ink outline-none placeholder:text-muted/70"
        />

        {showMeta && (
          <div className="mt-3 grid grid-cols-1 gap-2.5 rounded-lg border border-hairline bg-canvas p-3 sm:grid-cols-3">
            <div>
              <label className="block text-[12px] font-medium text-muted">
                日期
              </label>
              <input
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="mt-1 h-10 w-full min-w-0 rounded-lg border border-hairline bg-surface px-2.5 text-[15px] text-ink outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-muted">
                空间
              </label>
              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="mt-1 h-10 w-full min-w-0 rounded-lg border border-hairline bg-surface px-2.5 text-[15px] text-ink outline-none focus:border-accent"
              >
                <option value="">不指定</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-medium text-muted">
                关联装修阶段
              </label>
              <select
                value={stageId}
                onChange={(e) => setStageId(e.target.value)}
                className="mt-1 h-10 w-full min-w-0 rounded-lg border border-hairline bg-surface px-2.5 text-[15px] text-ink outline-none focus:border-accent"
              >
                <option value="">不指定</option>
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {(showPhotos || photoItems.length > 0) && (
          <div className="mt-3">
            <MultiPhotoPicker
              items={photoItems}
              onChange={setPhotoItems}
              maxCount={9}
              disabled={saving}
              compact
            />
          </div>
        )}

        {(showLocation || locationName) && (
          <div className="mt-3">
            <LocationPicker
              value={locationName}
              onChange={setLocationName}
              onCoordsChange={setLocationCoords}
              disabled={saving}
              placeholder="工地、建材市场或所在位置"
            />
          </div>
        )}

        {error && (
          <p role="alert" className="mt-2.5 text-[13px] font-medium text-warn">
            {error}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowMeta((v) => !v)}
              className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[13px] transition-colors duration-150 ${
                showMeta
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-hairline bg-canvas text-muted hover:text-ink"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="max-w-[140px] truncate">
                {selectedRoomName} · {selectedStageName}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowMeta((v) => !v)}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-hairline bg-canvas px-2.5 text-[13px] text-muted tabular-nums hover:text-ink"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>{entryDate.slice(5)}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowPhotos((v) => !v)}
              className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[13px] transition-colors duration-150 ${
                showPhotos || photoItems.length > 0
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-hairline bg-canvas text-muted hover:text-ink"
              }`}
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>
                图片{photoItems.length > 0 ? `(${photoItems.length})` : ""}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowLocation((v) => !v)}
              className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[13px] transition-colors duration-150 ${
                showLocation || locationName
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-hairline bg-canvas text-muted hover:text-ink"
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>位置</span>
            </button>

            <button
              type="button"
              onClick={() => setIsPublic((v) => !v)}
              className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[13px] transition-colors duration-150 ${
                isPublic
                  ? "border-done/40 bg-done/10 text-done"
                  : "border-hairline bg-canvas text-muted hover:text-ink"
              }`}
            >
              {isPublic ? (
                <>
                  <Globe className="h-3.5 w-3.5" />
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
            type="submit"
            disabled={saving || !title.trim() || !content.trim()}
            className="h-9 shrink-0 whitespace-nowrap rounded-lg bg-accent px-4 text-[13px] font-medium text-white transition-opacity duration-150 hover:opacity-90 disabled:opacity-40"
          >
            {uploadProgress ??
              (saving ? "保存中..." : editing ? "保存修改" : "发布日记")}
          </button>
        </div>
      </form>

      <div className="flex items-center justify-between">
        <p className="text-[13px] text-muted tabular-nums">
          共 {diaries.length} 篇施工记录
        </p>
      </div>

      {loading && diaries.length === 0 ? (
        <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-4">
          {[1, 2].map((n) => (
            <div key={n} className="space-y-2.5 py-4">
              <div className="h-3.5 w-1/2 animate-pulse rounded bg-subtle" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-subtle" />
              <div className="h-3.5 w-full animate-pulse rounded bg-subtle" />
            </div>
          ))}
        </div>
      ) : diaries.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-surface p-8 text-center text-[13px] text-muted">
          暂无施工日记
        </div>
      ) : (
        <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-4">
          {diaries.map((diary) => (
            <div key={diary.id} className="py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted tabular-nums">
                    <span>{diary.entryDate}</span>
                    <span>·</span>
                    <span>{diary.stageName}</span>
                    <span>·</span>
                    <span>{diary.roomName}</span>
                    <span className="inline-flex items-center gap-1">
                      {diary.isPublic ? (
                        <>
                          <Globe className="h-3.5 w-3.5 text-done" />
                          <span>公开</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          <span>仅自己可见</span>
                        </>
                      )}
                    </span>
                  </div>
                  <h3 className="mt-1 text-[16px] font-semibold text-ink">
                    {diary.title}
                  </h3>
                  <p className="mt-1 whitespace-pre-line text-[15px] text-muted">
                    {diary.content}
                  </p>
                  {diary.locationName && (
                    <p className="mt-1.5 inline-flex items-center gap-1 text-[13px] text-muted">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <span className="truncate">{diary.locationName}</span>
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(diary)}
                    aria-label="编辑日记"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => handleDelete(diary)}
                    aria-label="删除日记"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-subtle hover:text-warn disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {diary.images.length > 0 && (
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {diary.images.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() =>
                        setLightbox({
                          images: diary.images.map((i) => ({
                            url: i.url,
                            caption: i.caption || diary.title,
                          })),
                          index: idx,
                        })
                      }
                      aria-label="查看大图"
                      className="block w-full cursor-zoom-in overflow-hidden rounded-lg border border-hairline bg-subtle"
                    >
                      <img
                        src={img.url}
                        alt={img.caption || diary.title}
                        className="aspect-square w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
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
