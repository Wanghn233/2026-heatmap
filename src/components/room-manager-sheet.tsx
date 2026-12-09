"use client";

import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";

export type ManagedRoom = {
  id: number;
  name: string;
  areaSqm?: string | null;
};

export function RoomManagerSheet({
  open,
  onClose,
  rooms,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  rooms: ManagedRoom[];
  onChanged: () => Promise<void>;
}) {
  const [newName, setNewName] = useState("");
  const [newArea, setNewArea] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editArea, setEditArea] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setError(null);

    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          areaSqm: newArea.trim() || null,
          sortOrder: (rooms.length + 1) * 10,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "新增空间失败");
        return;
      }
      setNewName("");
      setNewArea("");
      await onChanged();
    } catch {
      setError("网络异常，请稍后重试");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (room: ManagedRoom) => {
    setEditingId(room.id);
    setEditName(room.name);
    setEditArea(room.areaSqm ? String(Number(room.areaSqm)) : "");
    setError(null);
  };

  const saveEdit = async (roomId: number) => {
    if (!editName.trim()) return;
    setBusy(true);
    setError(null);

    try {
      const res = await fetch(`/api/rooms/${roomId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          areaSqm: editArea.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "保存失败");
        return;
      }
      setEditingId(null);
      await onChanged();
    } catch {
      setError("网络异常，请稍后重试");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (room: ManagedRoom) => {
    if (!window.confirm(`确定删除空间「${room.name}」吗？（已关联该空间的日记不会被删除）`)) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${room.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "删除失败");
        return;
      }
      await onChanged();
    } catch {
      setError("网络异常，删除失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="管理空间">
      <div className="space-y-5">
        <form onSubmit={handleAdd} autoComplete="off" className="space-y-2.5">
          <div className="grid grid-cols-[minmax(0,1fr)_80px_44px] gap-2">
            <input
              type="text"
              autoComplete="off"
              data-form-type="other"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="新增房间（如：书房）"
              className="h-11 w-full min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
            />
            <input
              type="number"
              autoComplete="off"
              data-form-type="other"
              step="0.1"
              min="0"
              value={newArea}
              onChange={(e) => setNewArea(e.target.value)}
              placeholder="㎡"
              className="h-11 w-full min-w-0 rounded-lg border border-hairline bg-canvas px-2.5 text-[16px] text-ink outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={busy || !newName.trim()}
              aria-label="新增空间"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-accent text-white disabled:opacity-40"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
          {error && (
            <p role="alert" className="text-[13px] font-medium text-warn">
              {error}
            </p>
          )}
        </form>

        <div className="divide-y divide-hairline rounded-xl border border-hairline bg-canvas px-3.5">
          {rooms.map((room) => {
            const isEditing = editingId === room.id;
            return (
              <div
                key={room.id}
                className="flex items-center justify-between gap-2 py-3"
              >
                {isEditing ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <input
                      type="text"
                      autoComplete="off"
                      data-form-type="other"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="h-9 min-w-0 flex-1 rounded-md border border-accent bg-surface px-2.5 text-[16px] text-ink outline-none"
                    />
                    <input
                      type="number"
                      autoComplete="off"
                      data-form-type="other"
                      step="0.1"
                      min="0"
                      value={editArea}
                      onChange={(e) => setEditArea(e.target.value)}
                      placeholder="㎡"
                      className="h-9 w-16 min-w-0 shrink-0 rounded-md border border-hairline bg-surface px-2 text-[16px] text-ink outline-none focus:border-accent"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => saveEdit(room.id)}
                      aria-label="保存"
                      className="flex h-9 w-9 items-center justify-center rounded-md bg-done text-white"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      aria-label="取消"
                      className="flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-subtle"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <span className="text-[15px] font-medium text-ink">
                        {room.name}
                      </span>
                      {room.areaSqm && (
                        <span className="ml-2 text-[13px] text-muted tabular-nums">
                          {Number(room.areaSqm)} ㎡
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(room)}
                        aria-label="编辑空间"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(room)}
                        disabled={busy}
                        aria-label="删除空间"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-warn"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </BottomSheet>
  );
}
