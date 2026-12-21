"use client";

import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  Check,
  Clock,
  ImagePlus,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  ImageLightbox,
  type LightboxImage,
} from "@/components/image-lightbox";
import {
  MultiPhotoPicker,
  commitPhotoDrafts,
  createLocalPhotoItems,
  revokeLocalPhotoItems,
  type PhotoDraftItem,
} from "@/components/multi-photo-picker";
import type { ExpensePaymentStage } from "@/db/schema";
import { consumePendingShareHandoff } from "@/lib/share-target";

export type ExpenseImage = {
  id: number;
  url: string;
};

export type ExpenseItem = {
  id: number;
  title: string;
  category: string;
  budgetAmount: number;
  paidAmount: number;
  pendingAmount: number;
  paymentStatus: string;
  vendorName: string | null;
  paidAt: string | null;
  payments: ExpensePaymentStage[];
  notes: string | null;
  images: ExpenseImage[];
};

const EXPENSE_CATEGORIES = [
  "硬装基装",
  "主材",
  "门窗定制",
  "软装家电",
  "设计监理",
  "其他",
];

const PAYMENT_STAGE_PRESETS = ["定金", "首付", "中期款", "尾款", "质保金"];

function getLocalTodayYmd(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function makeStageId(): string {
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

type PaymentDraft = {
  id: string;
  label: string;
  amount: string;
  paidAt: string;
  status: "paid" | "planned";
  note: string;
};

export function ExpenseManager({
  expenses,
  autoFocusNew = false,
  loading = false,
  dbConnected = true,
  onChanged,
  onDeleteLocal,
}: {
  expenses: ExpenseItem[];
  autoFocusNew?: boolean;
  loading?: boolean;
  dbConnected?: boolean;
  onChanged: () => Promise<void>;
  onDeleteLocal: (id: number) => void;
}) {
  const [editing, setEditing] = useState<ExpenseItem | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("硬装基装");
  const [vendor, setVendor] = useState("");
  const [budget, setBudget] = useState("");
  const [paid, setPaid] = useState("");
  const [paidAt, setPaidAt] = useState("");
  const [notes, setNotes] = useState("");
  const [payments, setPayments] = useState<PaymentDraft[]>([]);
  const [photoItems, setPhotoItems] = useState<PhotoDraftItem[]>([]);
  const [showPhotos, setShowPhotos] = useState(false);
  const [showStages, setShowStages] = useState(false);

  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{
    images: LightboxImage[];
    index: number;
  } | null>(null);

  const formRef = useRef<HTMLFormElement | null>(null);
  const titleRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (autoFocusNew) {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      titleRef.current?.focus();
    }
  }, [autoFocusNew]);

  useEffect(() => {
    const shared = consumePendingShareHandoff("expense");
    if (!shared) return;
    if (shared.files.length > 0) {
      setShowPhotos(true);
      const items = createLocalPhotoItems(shared.files.slice(0, 9));
      setPhotoItems((prev) => [...prev, ...items].slice(0, 9));
    }
    if (shared.title) {
      setTitle((prev) => (prev.trim() ? prev : shared.title));
    }
    const sharedNote = [shared.text, shared.url]
      .filter(Boolean)
      .join(" ")
      .trim();
    if (sharedNote) {
      setNotes((prev) => (prev.trim() ? prev : sharedNote));
    }
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    titleRef.current?.focus();
  }, []);

  const resetForm = () => {
    revokeLocalPhotoItems(photoItems);
    setEditing(null);
    setTitle("");
    setCategory("硬装基装");
    setVendor("");
    setBudget("");
    setPaid("");
    setPaidAt("");
    setNotes("");
    setPayments([]);
    setPhotoItems([]);
    setShowPhotos(false);
    setShowStages(false);
    setUploadProgress(null);
    setError(null);
  };

  const startEdit = (item: ExpenseItem) => {
    revokeLocalPhotoItems(photoItems);
    setEditing(item);
    setTitle(item.title);
    setCategory(item.category || "硬装基装");
    setVendor(item.vendorName ?? "");
    setBudget(item.budgetAmount > 0 ? String(item.budgetAmount) : "");
    setPaid(item.paidAmount > 0 ? String(item.paidAmount) : "");
    setPaidAt(item.paidAt ?? "");
    setNotes(item.notes ?? "");
    setPayments(
      item.payments.map((p) => ({
        id: p.id,
        label: p.label,
        amount: p.amount > 0 ? String(p.amount) : "",
        paidAt: p.paidAt ?? "",
        status: p.status,
        note: p.note ?? "",
      })),
    );
    setPhotoItems(
      item.images.map((img) => ({
        kind: "existing" as const,
        id: img.id,
        url: img.url,
      })),
    );
    setShowStages(item.payments.length > 0);
    setShowPhotos(item.images.length > 0);
    setUploadProgress(null);
    setError(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const addPaymentStage = (presetLabel?: string) => {
    setShowStages(true);
    const label = presetLabel ?? `第 ${payments.length + 1} 期`;
    const isPlannedDefault = label === "尾款" || label === "质保金";
    setPayments((prev) => [
      ...prev,
      {
        id: makeStageId(),
        label,
        amount: "",
        paidAt: isPlannedDefault ? "" : getLocalTodayYmd(),
        status: isPlannedDefault ? "planned" : "paid",
        note: "",
      },
    ]);
  };

  const updatePaymentStage = (id: string, patch: Partial<PaymentDraft>) => {
    setPayments((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    );
  };

  const removePaymentStage = (id: string) => {
    setPayments((prev) => prev.filter((p) => p.id !== id));
  };

  const normalizedStages: ExpensePaymentStage[] = payments
    .filter((p) => p.label.trim() || Number(p.amount) > 0)
    .map((p) => ({
      id: p.id,
      label: p.label.trim() || "阶段付款",
      amount: Math.max(Number(p.amount) || 0, 0),
      paidAt: p.paidAt.trim(),
      status: p.status,
      note: p.note.trim() || undefined,
    }));

  const stagesPaidSum = normalizedStages
    .filter((p) => p.status === "paid")
    .reduce((s, p) => s + p.amount, 0);
  const stagesTotalSum = normalizedStages.reduce((s, p) => s + p.amount, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("请先填写账目名称");
      titleRef.current?.focus();
      return;
    }

    const rawBudget = Number(budget) || 0;
    const effectiveBudget =
      rawBudget > 0
        ? rawBudget
        : normalizedStages.length > 0
          ? Math.max(stagesTotalSum, stagesPaidSum)
          : 0;
    const effectivePaid =
      normalizedStages.length > 0 ? stagesPaidSum : Number(paid) || 0;
    const effectivePending = Math.max(effectiveBudget - effectivePaid, 0);
    const paymentStatus =
      effectivePaid <= 0
        ? "planned"
        : effectiveBudget > 0 && effectivePaid >= effectiveBudget
          ? "fully_paid"
          : "deposit_paid";

    setSaving(true);
    setError(null);
    try {
      const { mediaIds } = await commitPhotoDrafts(
        photoItems,
        {
          preset: "diary",
          category: "contract",
          isPublic: false,
        },
        (done, total) => setUploadProgress(`上传凭证 ${done}/${total}...`),
      );
      setUploadProgress(null);

      if (dbConnected) {
        const url = editing ? `/api/expenses/${editing.id}` : "/api/expenses";
        const method = editing ? "PATCH" : "POST";
        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            category,
            budgetAmount: effectiveBudget,
            paidAmount: effectivePaid,
            pendingAmount: effectivePending,
            paymentStatus,
            vendorName: vendor.trim() || null,
            paidAt: paidAt.trim() || null,
            payments: normalizedStages,
            notes: notes.trim() || null,
            mediaIds,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error || "保存失败，请稍后重试");
          setSaving(false);
          return;
        }
        await onChanged();
      }
      resetForm();
    } catch (err) {
      setUploadProgress(null);
      setError(err instanceof Error ? err.message : "网络异常，请稍后重试");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStagePaid = async (
    expense: ExpenseItem,
    stageId: string,
  ) => {
    const today = getLocalTodayYmd();
    const nextPayments: ExpensePaymentStage[] = expense.payments.map((p) => {
      if (p.id !== stageId) return p;
      const nextStatus = p.status === "paid" ? "planned" : "paid";
      return {
        ...p,
        status: nextStatus,
        paidAt: nextStatus === "paid" ? p.paidAt || today : p.paidAt,
      };
    });

    if (dbConnected) {
      const res = await fetch(`/api/expenses/${expense.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payments: nextPayments }),
      });
      if (res.ok) {
        await onChanged();
      }
    }
  };

  const handleDelete = async (item: ExpenseItem) => {
    if (!window.confirm(`确定删除账目「${item.title}」吗？`)) return;
    onDeleteLocal(item.id);
    if (editing?.id === item.id) {
      resetForm();
    }
    if (dbConnected) {
      await fetch(`/api/expenses/${item.id}`, { method: "DELETE" }).catch(
        () => {},
      );
    }
  };

  const totalBudget = expenses.reduce((s, e) => s + e.budgetAmount, 0);
  const totalPaid = expenses.reduce((s, e) => s + e.paidAmount, 0);
  const totalPending = expenses.reduce((s, e) => s + e.pendingAmount, 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-2.5 tabular-nums">
        <div className="rounded-xl border border-hairline bg-surface p-3.5">
          <p className="text-[13px] text-muted">总预算</p>
          <p className="mt-1 text-[16px] font-semibold text-ink">
            ¥{totalBudget.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-hairline bg-surface p-3.5">
          <p className="text-[13px] text-muted">已付</p>
          <p className="mt-1 text-[16px] font-semibold text-accent">
            ¥{totalPaid.toLocaleString()}
          </p>
        </div>
        <div className="rounded-xl border border-hairline bg-surface p-3.5">
          <p className="text-[13px] text-muted">待付尾款</p>
          <p className="mt-1 text-[16px] font-semibold text-warn">
            ¥{totalPending.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Inline Expense Composer / Editor Card */}
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        autoComplete="off"
        className="space-y-3 rounded-xl border border-hairline bg-surface p-4"
      >
        {editing && (
          <div className="flex items-center justify-between border-b border-hairline pb-2.5 text-[13px]">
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

        <div className="space-y-1.5">
          <label
            htmlFor="expense-title-input"
            className="flex items-center gap-1 text-[13px] font-medium text-ink"
          >
            <span>账目名称</span>
            <span className="text-warn" aria-hidden="true">
              *
            </span>
          </label>
          <input
            id="expense-title-input"
            ref={titleRef}
            type="text"
            autoComplete="off"
            data-form-type="other"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError(null);
            }}
            placeholder="例如：阳台断桥铝封窗"
            className="h-10 w-full rounded-lg border border-hairline bg-canvas px-3 text-[16px] font-medium text-ink outline-none placeholder:text-muted/70 focus:border-accent"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-2.5 text-[15px] text-ink outline-none focus:border-accent"
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="text"
            autoComplete="nope"
            data-form-type="other"
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
            placeholder="商家（选填）"
            className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
          />
          <input
            type="number"
            autoComplete="nope"
            data-form-type="other"
            min={0}
            step="0.01"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            placeholder="合同总额（元）"
            className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
          />
          {payments.length === 0 ? (
            <input
              type="number"
              autoComplete="nope"
              data-form-type="other"
              min={0}
              step="0.01"
              value={paid}
              onChange={(e) => setPaid(e.target.value)}
              placeholder="已付（元）"
              className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
            />
          ) : (
            <div className="flex h-10 items-center rounded-lg border border-hairline bg-subtle/60 px-3 text-[13px] font-medium text-accent tabular-nums">
              已付 ¥{stagesPaidSum.toLocaleString()}
            </div>
          )}
        </div>

        {/* Single paidAt + notes when no stages, or notes always */}
        <div
          className={`grid gap-2.5 ${
            payments.length === 0 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
          }`}
        >
          {payments.length === 0 && (
            <input
              type="date"
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
              aria-label="付款日期"
              className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-2.5 text-[15px] text-ink outline-none focus:border-accent tabular-nums"
            />
          )}
          <input
            type="text"
            autoComplete="off"
            data-form-type="other"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="备注，例如：含安装费、质保5年（选填）"
            className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
          />
        </div>

        {/* Staged Payment Milestones Editor */}
        {(showStages || payments.length > 0) && (
          <div className="space-y-2.5 rounded-lg border border-hairline bg-canvas p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-ink">
                分阶段付款节点
              </span>
              <div className="flex flex-wrap items-center gap-1">
                {PAYMENT_STAGE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => addPaymentStage(preset)}
                    className="inline-flex h-7 items-center gap-0.5 rounded-md border border-hairline bg-surface px-2 text-[12px] text-muted transition-colors hover:border-accent hover:text-accent"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{preset}</span>
                  </button>
                ))}
              </div>
            </div>

            {payments.length === 0 ? (
              <p className="py-2 text-center text-[12px] text-muted">
                点击上方节点快速添加定金、中期款、尾款等付款时间点
              </p>
            ) : (
              <div className="space-y-2">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="space-y-2 rounded-lg border border-hairline bg-surface p-2.5"
                  >
                    <div className="grid grid-cols-[1fr_1fr_auto] gap-2 sm:grid-cols-[1.1fr_1fr_1.1fr_auto_auto]">
                      <input
                        type="text"
                        autoComplete="off"
                        data-form-type="other"
                        value={p.label}
                        onChange={(e) =>
                          updatePaymentStage(p.id, { label: e.target.value })
                        }
                        placeholder="节点名（如定金）"
                        className="h-9 min-w-0 rounded-md border border-hairline bg-canvas px-2.5 text-[14px] text-ink outline-none focus:border-accent"
                      />
                      <input
                        type="number"
                        autoComplete="nope"
                        data-form-type="other"
                        min={0}
                        step="0.01"
                        value={p.amount}
                        onChange={(e) =>
                          updatePaymentStage(p.id, { amount: e.target.value })
                        }
                        placeholder="金额（元）"
                        className="h-9 min-w-0 rounded-md border border-hairline bg-canvas px-2.5 text-[14px] text-ink outline-none focus:border-accent tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => removePaymentStage(p.id)}
                        aria-label="删除付款节点"
                        className="flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-warn sm:order-last"
                      >
                        <X className="h-4 w-4" />
                      </button>
                      <input
                        type="date"
                        value={p.paidAt}
                        onChange={(e) =>
                          updatePaymentStage(p.id, { paidAt: e.target.value })
                        }
                        aria-label="付款时间"
                        className="col-span-2 h-9 min-w-0 rounded-md border border-hairline bg-canvas px-2 text-[14px] text-ink outline-none focus:border-accent tabular-nums sm:col-span-1"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const nextStatus =
                            p.status === "paid" ? "planned" : "paid";
                          updatePaymentStage(p.id, {
                            status: nextStatus,
                            paidAt:
                              nextStatus === "paid"
                                ? p.paidAt || getLocalTodayYmd()
                                : p.paidAt,
                          });
                        }}
                        className={`h-9 shrink-0 rounded-md border px-2.5 text-[12px] font-medium transition-colors ${
                          p.status === "paid"
                            ? "border-done/40 bg-done/10 text-done"
                            : "border-hairline bg-canvas text-muted hover:text-ink"
                        }`}
                      >
                        {p.status === "paid" ? "已付" : "待付"}
                      </button>
                    </div>
                    <input
                      type="text"
                      autoComplete="off"
                      data-form-type="other"
                      value={p.note}
                      onChange={(e) =>
                        updatePaymentStage(p.id, { note: e.target.value })
                      }
                      placeholder="节点备注，如微信转账、验收后付（选填）"
                      className="h-8 w-full rounded-md border border-hairline bg-canvas px-2.5 text-[13px] text-ink outline-none focus:border-accent"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Multi-photo Picker */}
        {(showPhotos || photoItems.length > 0) && (
          <div>
            <MultiPhotoPicker
              items={photoItems}
              onChange={setPhotoItems}
              maxCount={9}
              disabled={saving}
              compact
            />
          </div>
        )}

        {error && (
          <p role="alert" className="text-[13px] font-medium text-warn">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (!showStages && payments.length === 0) {
                  addPaymentStage("定金");
                } else {
                  setShowStages((v) => !v);
                }
              }}
              className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-[13px] transition-colors duration-150 ${
                showStages || payments.length > 0
                  ? "border-accent bg-accent-soft text-accent"
                  : "border-hairline bg-canvas text-muted hover:text-ink"
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>
                付款节点{payments.length > 0 ? `(${payments.length})` : ""}
              </span>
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
                凭证图片{photoItems.length > 0 ? `(${photoItems.length})` : ""}
              </span>
            </button>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="h-9 shrink-0 whitespace-nowrap rounded-lg bg-accent px-4 text-[13px] font-medium text-white transition-opacity duration-150 disabled:opacity-40"
          >
            {uploadProgress ??
              (saving ? "保存中..." : editing ? "保存修改" : "保存账目")}
          </button>
        </div>
      </form>

      {loading && expenses.length === 0 ? (
        <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="space-y-2 py-3.5">
              <div className="h-4 w-1/2 animate-pulse rounded bg-subtle" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-subtle" />
            </div>
          ))}
        </div>
      ) : expenses.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-surface p-8 text-center text-[13px] text-muted">
          暂无账目记录
        </div>
      ) : (
        <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-4">
          {expenses.map((e) => (
            <div key={e.id} className="space-y-2.5 py-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium text-ink">
                    {e.title}
                  </p>
                  <p className="mt-0.5 text-[13px] text-muted tabular-nums">
                    {e.category}
                    {e.vendorName ? ` · ${e.vendorName}` : ""}
                    {e.paidAt && e.payments.length === 0 ? ` · ${e.paidAt}` : ""}
                  </p>
                  {e.notes && (
                    <p className="mt-1 text-[13px] text-muted">{e.notes}</p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <div className="mr-1 text-right tabular-nums">
                    <p className="text-[15px] font-semibold text-ink">
                      已付 ¥{e.paidAmount.toLocaleString()}
                    </p>
                    <p
                      className={`text-[12px] ${
                        e.pendingAmount > 0 ? "text-warn" : "text-done"
                      }`}
                    >
                      {e.pendingAmount > 0
                        ? `尾款 ¥${e.pendingAmount.toLocaleString()}`
                        : "已结清"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => startEdit(e)}
                    aria-label="编辑账目"
                    className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-ink"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(e)}
                    aria-label="删除账目"
                    className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-warn"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Payment timeline */}
              {e.payments.length > 0 && (
                <div className="space-y-1.5 rounded-lg bg-canvas px-3 py-2">
                  {e.payments.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 text-[13px]"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleStagePaid(e, p.id)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                            p.status === "paid"
                              ? "bg-done/15 text-done"
                              : "bg-subtle text-muted"
                          }`}
                        >
                          {p.status === "paid" ? (
                            <Check className="h-2.5 w-2.5" />
                          ) : (
                            <Clock className="h-2.5 w-2.5" />
                          )}
                        </span>
                        <span
                          className={`font-medium ${
                            p.status === "paid" ? "text-ink" : "text-muted"
                          }`}
                        >
                          {p.label}
                        </span>
                        {p.paidAt && (
                          <span className="text-[12px] text-muted tabular-nums">
                            {p.paidAt}
                          </span>
                        )}
                        {p.note && (
                          <span className="truncate text-[12px] text-muted">
                            · {p.note}
                          </span>
                        )}
                      </button>
                      <span
                        className={`shrink-0 font-medium tabular-nums ${
                          p.status === "paid" ? "text-ink" : "text-muted"
                        }`}
                      >
                        ¥{p.amount.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Attached receipt/contract images */}
              {e.images.length > 0 && (
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                  {e.images.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() =>
                        setLightbox({
                          images: e.images.map((i) => ({
                            url: i.url,
                            caption: e.title,
                          })),
                          index: idx,
                        })
                      }
                      aria-label="查看大图"
                      className="block aspect-square w-full cursor-zoom-in overflow-hidden rounded-lg border border-hairline bg-subtle"
                    >
                      <img
                        src={img.url}
                        alt={e.title}
                        className="h-full w-full object-cover"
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
