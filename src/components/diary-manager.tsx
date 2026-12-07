"use client";

import { useEffect, useRef, useState } from "react";
import {
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { uploadImageFile, type UploadedPhoto } from "@/lib/upload-client";

export type DiaryItem = {
  id: number;
  title: string;
  content: string;
  entryDate: string;
  stageId: number | null;
  stageName: string;
  roomId: number | null;
  roomName: string;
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
  onChanged,
}: {
  diaries: DiaryItem[];
  stages: StageOption[];
  rooms: RoomOption[];
  autoOpenNew?: boolean;
  onChanged: () => Promise<void>;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<DiaryItem | null>(null);

  const [title, setTitle] = useState("");
  const [entryDate, setEntryDate] = useState(getLocalTodayYmd);
  const [stageId, setStageId] = useState<string>("");
  const [roomId, setRoomId] = useState<string>("");
  const [content, setContent] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);

  const [uploadingCount, setUploadingCount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const autoOpenedRef = useRef(false);

  const openCreate = () => {
    setEditing(null);
    setError(null);
    // 尝试恢复本地未提交草稿（工地弱网防丢字）
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const draft = JSON.parse(raw);
        setTitle(draft.title ?? "");
        setContent(draft.content ?? "");
        setEntryDate(draft.entryDate ?? getLocalTodayYmd());
        setStageId(draft.stageId ?? "");
        setRoomId(draft.roomId ?? "");
        setIsPublic(draft.isPublic ?? true);
        setPhotos(Array.isArray(draft.photos) ? draft.photos : []);
        setSheetOpen(true);
        return;
      }
    } catch {
      // ignore corrupted draft
    }

    setTitle("");
    setContent("");
    setEntryDate(getLocalTodayYmd());
    setStageId(stages[0] ? String(stages[0].id) : "");
    setRoomId(rooms[0] ? String(rooms[0].id) : "");
    setIsPublic(true);
    setPhotos([]);
    setSheetOpen(true);
  };

  useEffect(() => {
    if (autoOpenNew && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      openCreate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenNew]);

  // 新建日记时自动暂存草稿到本地
  useEffect(() => {
    if (!sheetOpen || editing) return;
    if (!title && !content && photos.length === 0) return;
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          title,
          content,
          entryDate,
          stageId,
          roomId,
          isPublic,
          photos,
        }),
      );
    } catch {
      // ignore quota error
    }
  }, [sheetOpen, editing, title, content, entryDate, stageId, roomId, isPublic, photos]);

  const openEdit = (diary: DiaryItem) => {
    setEditing(diary);
    setError(null);
    setTitle(diary.title);
    setEntryDate(diary.entryDate);
    setStageId(diary.stageId ? String(diary.stageId) : "");
    setRoomId(diary.roomId ? String(diary.roomId) : "");
    setContent(diary.content);
    setIsPublic(diary.isPublic);
    setPhotos(diary.images);
    setSheetOpen(true);
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    e.target.value = "";

    setError(null);
    setUploadingCount((c) => c + files.length);

    for (const file of files) {
      try {
        const uploaded = await uploadImageFile(file, {
          preset: "diary",
          category: "site_photo",
          isPublic,
          stageId: stageId ? Number(stageId) : null,
          roomId: roomId ? Number(roomId) : null,
        });
        setPhotos((prev) => [...prev, uploaded]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "图片上传失败");
      } finally {
        setUploadingCount((c) => Math.max(0, c - 1));
      }
    }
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
      const payload = {
        title: title.trim(),
        content: content.trim(),
        entryDate,
        stageId: stageId ? Number(stageId) : null,
        roomId: roomId ? Number(roomId) : null,
        isPublic,
        mediaIds: photos.map((p) => p.id),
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
      setSheetOpen(false);
    } catch {
      setError("网络异常，草稿已自动保存在本地，恢复网络后重试即可");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    if (!window.confirm(`确定删除日记「${editing.title}」吗？`)) return;

    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/diaries/${editing.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "删除失败");
        setDeleting(false);
        return;
      }
      await onChanged();
      setSheetOpen(false);
    } catch {
      setError("网络异常，删除失败");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] text-muted tabular-nums">
          共 {diaries.length} 篇施工记录
        </p>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-[13px] font-medium text-white transition-opacity duration-150 hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          <span>写日记</span>
        </button>
      </div>

      {diaries.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-surface p-8 text-center">
          <p className="text-[15px] font-medium text-ink">还没有施工日记</p>
          <p className="mt-1 text-[13px] text-muted">
            点击右上角「写日记」，记录第一次量房、拆改或现场照片。
          </p>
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
                  <p className="mt-1 line-clamp-2 text-[15px] text-muted">
                    {diary.content}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openEdit(diary)}
                  aria-label="编辑日记"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </div>

              {diary.images.length > 0 && (
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {diary.images.map((img) => (
                    <img
                      key={img.id}
                      src={img.url}
                      alt={img.caption || diary.title}
                      className="aspect-square w-full rounded-lg border border-hairline bg-subtle object-cover"
                    />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Diary Bottom Sheet */}
      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editing ? "编辑施工日记" : "写施工日记"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[13px] font-medium text-muted">
              标题
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：水电交底完成，客厅点位微调"
              className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[13px] font-medium text-muted">
                日期
              </label>
              <input
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-muted">
                空间
              </label>
              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
              >
                <option value="">不指定</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[13px] font-medium text-muted">
              关联装修阶段
            </label>
            <select
              value={stageId}
              onChange={(e) => setStageId(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
            >
              <option value="">不指定</option>
              {stages.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[13px] font-medium text-muted">
              正文记录
            </label>
            <textarea
              rows={5}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="记录今天的施工进展、尺寸确认、验收情况或踩坑提醒..."
              className="mt-1.5 w-full rounded-lg border border-hairline bg-canvas p-3 text-[16px] leading-relaxed text-ink outline-none focus:border-accent"
            />
          </div>

          {/* Photo uploader */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-muted">
                现场照片（自动压缩优化）
              </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingCount > 0}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-hairline bg-surface px-3 text-[13px] font-medium text-ink hover:border-accent disabled:opacity-50"
              >
                {uploadingCount > 0 ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-accent" />
                    <span>上传中（{uploadingCount}）</span>
                  </>
                ) : (
                  <>
                    <ImagePlus className="h-4 w-4 text-accent" />
                    <span>添加照片</span>
                  </>
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleFilesSelected}
                className="hidden"
              />
            </div>

            {photos.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {photos.map((photo) => (
                  <div
                    key={photo.id}
                    className="relative overflow-hidden rounded-lg border border-hairline bg-subtle"
                  >
                    <img
                      src={photo.url}
                      alt=""
                      className="aspect-square w-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label="移除照片"
                      onClick={() =>
                        setPhotos((prev) =>
                          prev.filter((item) => item.id !== photo.id),
                        )
                      }
                      className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Public visibility toggle */}
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-hairline bg-canvas px-3.5 py-3">
            <div>
              <span className="block text-[15px] font-medium text-ink">
                公开分享给朋友看
              </span>
              <span className="block text-[13px] text-muted">
                关闭后仅自己登录后可见
              </span>
            </div>
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="h-5 w-5 accent-[var(--accent)]"
            />
          </label>

          {error && (
            <p role="alert" className="text-[13px] font-medium text-warn">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2.5 pt-2">
            {editing && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting || saving}
                className="inline-flex h-11 items-center justify-center gap-1 rounded-lg border border-hairline px-3.5 text-[13px] font-medium text-warn hover:border-warn disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                <span>{deleting ? "删除中..." : "删除"}</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving || uploadingCount > 0}
              className="flex h-11 flex-1 items-center justify-center rounded-lg bg-accent text-[15px] font-medium text-white transition-opacity duration-150 hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "保存中..." : editing ? "保存修改" : "发布日记"}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
