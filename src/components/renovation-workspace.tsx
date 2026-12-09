"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowRightLeft,
  Check,
  Circle,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { DiaryManager, type DiaryItem } from "@/components/diary-manager";
import { GanttChart, type GanttStageItem } from "@/components/gantt-chart";
import {
  RoomManagerSheet,
  type ManagedRoom,
} from "@/components/room-manager-sheet";
import { readLocalCache, writeLocalCache } from "@/lib/local-cache";

export type ExpenseItem = {
  id: number;
  title: string;
  category: string;
  budgetAmount: number;
  paidAmount: number;
  pendingAmount: number;
  paymentStatus: string;
  vendorName: string | null;
  notes: string | null;
};

export type ChecklistItem = {
  id: number;
  stageId: number;
  stageName: string;
  title: string;
  status: string;
  notes: string | null;
};

export type QuoteItem = {
  id: number;
  category: string;
  vendorName: string;
  contactInfo: string | null;
  quotedAmount: number | null;
  specsText: string;
  prosCons: string | null;
  status: string;
};

type SubTab = "diary" | "gantt" | "budget" | "checklists" | "quotes";

const TABS: { key: SubTab; label: string }[] = [
  { key: "diary", label: "施工日记" },
  { key: "gantt", label: "甘特排期" },
  { key: "budget", label: "预算记账" },
  { key: "checklists", label: "验收清单" },
  { key: "quotes", label: "商家比价" },
];

const EXPENSE_CATEGORIES = [
  "硬装基装",
  "主材",
  "门窗定制",
  "软装家电",
  "设计监理",
  "其他",
];

export function RenovationWorkspace({
  initialDiaries = [],
  initialStages = [],
  initialRooms = [],
  initialExpenses = [],
  initialChecklists = [],
  initialQuotes = [],
  dbConnected = true,
}: {
  initialDiaries?: DiaryItem[];
  initialStages?: GanttStageItem[];
  initialRooms?: ManagedRoom[];
  initialExpenses?: ExpenseItem[];
  initialChecklists?: ChecklistItem[];
  initialQuotes?: QuoteItem[];
  dbConnected?: boolean;
}) {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab") as SubTab | null;
  const action = searchParams.get("action");

  const [tab, setTab] = useState<SubTab>(
    initialTab && TABS.some((t) => t.key === initialTab) ? initialTab : "diary",
  );
  const [diaries, setDiaries] = useState<DiaryItem[]>(initialDiaries);
  const [stages, setStages] = useState<GanttStageItem[]>(initialStages);
  const [rooms, setRooms] = useState<ManagedRoom[]>(initialRooms);
  const [expenses, setExpenses] = useState<ExpenseItem[]>(initialExpenses);
  const [checklists, setChecklists] =
    useState<ChecklistItem[]>(initialChecklists);
  const [quotes, setQuotes] = useState<QuoteItem[]>(initialQuotes);
  const [hydrated, setHydrated] = useState(
    initialDiaries.length > 0 ||
      initialStages.length > 0 ||
      initialExpenses.length > 0,
  );
  const [roomSheetOpen, setRoomSheetOpen] = useState(false);

  // Inline Expense Form
  const [expTitle, setExpTitle] = useState("");
  const [expCategory, setExpCategory] = useState("硬装基装");
  const [expBudget, setExpBudget] = useState("");
  const [expPaid, setExpPaid] = useState("");
  const [expVendor, setExpVendor] = useState("");
  const [savingExp, setSavingExp] = useState(false);
  const expTitleRef = useRef<HTMLInputElement | null>(null);

  // Inline Checklist Form
  const [chkStageId, setChkStageId] = useState(
    initialStages[0] ? String(initialStages[0].id) : "",
  );
  const [chkTitle, setChkTitle] = useState("");
  const [chkNotes, setChkNotes] = useState("");
  const [savingChk, setSavingChk] = useState(false);

  // Inline Quote Form
  const [qCategory, setQCategory] = useState("");
  const [qVendor, setQVendor] = useState("");
  const [qAmount, setQAmount] = useState("");
  const [qSpecs, setQSpecs] = useState("");
  const [qContact, setQContact] = useState("");
  const [savingQuote, setSavingQuote] = useState(false);

  useEffect(() => {
    if (initialTab === "budget" && action === "new") {
      expTitleRef.current?.focus();
    }
  }, [initialTab, action]);

  useEffect(() => {
    const cached = readLocalCache<{
      diaries: DiaryItem[];
      stages: GanttStageItem[];
      rooms: ManagedRoom[];
      expenses: ExpenseItem[];
      checklists: ChecklistItem[];
      quotes: QuoteItem[];
    }>("renovation");
    if (cached) {
      if (Array.isArray(cached.diaries)) setDiaries(cached.diaries);
      if (Array.isArray(cached.stages)) {
        setStages(cached.stages);
        if (!chkStageId && cached.stages[0]) {
          setChkStageId(String(cached.stages[0].id));
        }
      }
      if (Array.isArray(cached.rooms)) setRooms(cached.rooms);
      if (Array.isArray(cached.expenses)) setExpenses(cached.expenses);
      if (Array.isArray(cached.checklists)) setChecklists(cached.checklists);
      if (Array.isArray(cached.quotes)) setQuotes(cached.quotes);
      setHydrated(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (
      dbConnected &&
      (diaries.length > 0 ||
        stages.length > 0 ||
        rooms.length > 0 ||
        expenses.length > 0 ||
        checklists.length > 0 ||
        quotes.length > 0)
    ) {
      writeLocalCache("renovation", {
        diaries,
        stages,
        rooms,
        expenses,
        checklists,
        quotes,
      });
    }
  }, [dbConnected, diaries, stages, rooms, expenses, checklists, quotes]);

  const reloadRooms = useCallback(async () => {
    const rRes = await fetch("/api/rooms");
    const rData = await rRes.json().catch(() => ({}));
    if (Array.isArray(rData.rooms)) setRooms(rData.rooms);
  }, []);

  const reloadDiariesAndStages = useCallback(async () => {
    const [dRes, sRes] = await Promise.all([
      fetch("/api/diaries"),
      fetch("/api/stages"),
    ]);
    const [dData, sData] = await Promise.all([
      dRes.json().catch(() => ({})),
      sRes.json().catch(() => ({})),
    ]);
    if (dData.dbReady) {
      setDiaries(Array.isArray(dData.diaries) ? dData.diaries : []);
      setStages(Array.isArray(sData.stages) ? sData.stages : []);
    }
  }, []);

  const reloadExpenses = useCallback(async () => {
    const res = await fetch("/api/expenses");
    const data = await res.json().catch(() => ({}));
    if (Array.isArray(data.expenses)) {
      setExpenses(
        data.expenses.map((e: Record<string, unknown>) => ({
          id: Number(e.id),
          title: String(e.title),
          category: String(e.category),
          budgetAmount: Number(e.budgetAmount ?? 0),
          paidAmount: Number(e.paidAmount ?? 0),
          pendingAmount: Number(e.pendingAmount ?? 0),
          paymentStatus: String(e.paymentStatus ?? "planned"),
          vendorName: (e.vendorName as string | null) ?? null,
          notes: (e.notes as string | null) ?? null,
        })),
      );
    }
  }, []);

  const reloadChecklists = useCallback(async () => {
    const res = await fetch("/api/checklists");
    const data = await res.json().catch(() => ({}));
    if (Array.isArray(data.checklists)) setChecklists(data.checklists);
  }, []);

  const reloadQuotes = useCallback(async () => {
    const res = await fetch("/api/quotes");
    const data = await res.json().catch(() => ({}));
    if (Array.isArray(data.quotes)) {
      setQuotes(
        data.quotes.map((q: Record<string, unknown>) => ({
          id: Number(q.id),
          category: String(q.category),
          vendorName: String(q.vendorName),
          contactInfo: (q.contactInfo as string | null) ?? null,
          quotedAmount: q.quotedAmount != null ? Number(q.quotedAmount) : null,
          specsText:
            ((q.specs as Record<string, unknown> | null)?.summary as string) ??
            "",
          prosCons: (q.prosCons as string | null) ?? null,
          status: String(q.status ?? "comparing"),
        })),
      );
    }
  }, []);

  useEffect(() => {
    if (!dbConnected) {
      setHydrated(true);
      return;
    }
    const syncAll = async () => {
      try {
        await Promise.all([
          reloadDiariesAndStages(),
          reloadRooms(),
          reloadExpenses(),
          reloadChecklists(),
          reloadQuotes(),
        ]);
      } catch {
        // Ignore offline errors
      } finally {
        setHydrated(true);
      }
    };
    syncAll();
    const onVisible = () => {
      if (document.visibilityState === "visible") syncAll();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [
    dbConnected,
    reloadDiariesAndStages,
    reloadRooms,
    reloadExpenses,
    reloadChecklists,
    reloadQuotes,
  ]);

  // Expense handlers
  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim()) return;
    const budget = Number(expBudget) || 0;
    const paid = Number(expPaid) || 0;
    const pending = Math.max(budget - paid, 0);
    const paymentStatus =
      paid === 0
        ? "planned"
        : budget > 0 && paid >= budget
          ? "fully_paid"
          : "deposit_paid";

    setSavingExp(true);
    try {
      if (dbConnected) {
        const res = await fetch("/api/expenses", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: expTitle.trim(),
            category: expCategory,
            budgetAmount: budget,
            paidAmount: paid,
            pendingAmount: pending,
            paymentStatus,
            vendorName: expVendor.trim() || null,
          }),
        });
        if (res.ok) await reloadExpenses();
      }
      setExpTitle("");
      setExpBudget("");
      setExpPaid("");
      setExpVendor("");
    } finally {
      setSavingExp(false);
    }
  };

  const handleDeleteExpense = async (id: number) => {
    if (!window.confirm("确定删除这条账目吗？")) return;
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    if (dbConnected) {
      await fetch(`/api/expenses/${id}`, { method: "DELETE" }).catch(() => {});
    }
  };

  // Checklist handlers
  const handleAddChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chkTitle.trim() || !chkStageId) return;
    setSavingChk(true);
    try {
      if (dbConnected) {
        const res = await fetch("/api/checklists", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stageId: Number(chkStageId),
            title: chkTitle.trim(),
            notes: chkNotes.trim() || null,
          }),
        });
        if (res.ok) await reloadChecklists();
      }
      setChkTitle("");
      setChkNotes("");
    } finally {
      setSavingChk(false);
    }
  };

  const toggleCheck = async (item: ChecklistItem) => {
    const nextStatus = item.status === "passed" ? "pending" : "passed";
    setChecklists((prev) =>
      prev.map((c) => (c.id === item.id ? { ...c, status: nextStatus } : c)),
    );
    if (dbConnected) {
      await fetch(`/api/checklists/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      }).catch(() => {});
    }
  };

  const handleDeleteCheck = async (id: number) => {
    setChecklists((prev) => prev.filter((c) => c.id !== id));
    if (dbConnected) {
      await fetch(`/api/checklists/${id}`, { method: "DELETE" }).catch(() => {});
    }
  };

  // Quote handlers
  const handleAddQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qCategory.trim() || !qVendor.trim()) return;
    setSavingQuote(true);
    try {
      if (dbConnected) {
        const res = await fetch("/api/quotes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            category: qCategory.trim(),
            vendorName: qVendor.trim(),
            quotedAmount: qAmount.trim() ? Number(qAmount) : null,
            specsText: qSpecs.trim() || null,
            contactInfo: qContact.trim() || null,
          }),
        });
        if (res.ok) await reloadQuotes();
      }
      setQCategory("");
      setQVendor("");
      setQAmount("");
      setQSpecs("");
      setQContact("");
    } finally {
      setSavingQuote(false);
    }
  };

  const handleSelectAndConvert = async (quote: QuoteItem) => {
    if (
      !window.confirm(
        `将「${quote.vendorName}」标记为已选定，并自动转入一条预算账目吗？`,
      )
    ) {
      return;
    }
    if (dbConnected) {
      const res = await fetch(`/api/quotes/${quote.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "selected", convertToExpense: true }),
      });
      if (res.ok) {
        await Promise.all([reloadQuotes(), reloadExpenses()]);
      }
    }
  };

  const handleDeleteQuote = async (id: number) => {
    if (!window.confirm("确定删除这条比价记录吗？")) return;
    setQuotes((prev) => prev.filter((q) => q.id !== id));
    if (dbConnected) {
      await fetch(`/api/quotes/${id}`, { method: "DELETE" }).catch(() => {});
    }
  };

  const totalBudget = expenses.reduce((s, e) => s + e.budgetAmount, 0);
  const totalPaid = expenses.reduce((s, e) => s + e.paidAmount, 0);
  const totalPending = expenses.reduce((s, e) => s + e.pendingAmount, 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
          装修总控
        </h1>
        <button
          type="button"
          onClick={() => setRoomSheetOpen(true)}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-hairline bg-surface px-3 text-[13px] font-medium text-ink transition-colors duration-150 hover:border-accent"
        >
          <SlidersHorizontal className="h-4 w-4 text-accent" />
          <span>管理空间</span>
        </button>
      </div>

      <div className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 md:mx-0 md:px-0">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`h-9 shrink-0 rounded-lg border px-3.5 text-[13px] font-medium transition-colors duration-150 ${
              tab === t.key
                ? "border-accent bg-accent text-white"
                : "border-hairline bg-surface text-muted hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div key={tab} className="animate-tab-enter">
        {tab === "diary" && (
          <DiaryManager
            diaries={diaries}
            stages={stages.map((s) => ({ id: s.id, name: s.name }))}
            rooms={rooms}
            autoOpenNew={action === "new-diary"}
            loading={!hydrated}
            onChanged={reloadDiariesAndStages}
          />
        )}

        {tab === "gantt" && (
          <GanttChart
            stages={stages}
            diaries={diaries}
            editable
            onChanged={reloadDiariesAndStages}
          />
        )}

        {tab === "budget" && (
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

            {/* Inline Expense Composer Card */}
            <form
              onSubmit={handleAddExpense}
              autoComplete="off"
              className="space-y-3 rounded-xl border border-hairline bg-surface p-4"
            >
              <input
                ref={expTitleRef}
                type="text"
                autoComplete="off"
                data-form-type="other"
                required
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="记一笔账，例如：阳台断桥铝封窗定金"
                className="w-full bg-transparent text-[16px] font-medium text-ink outline-none placeholder:text-muted/70"
              />

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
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
                  value={expVendor}
                  onChange={(e) => setExpVendor(e.target.value)}
                  placeholder="商家（选填）"
                  className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                />
                <input
                  type="number"
                  autoComplete="nope"
                  data-form-type="other"
                  min={0}
                  step="0.01"
                  value={expBudget}
                  onChange={(e) => setExpBudget(e.target.value)}
                  placeholder="总额（元）"
                  className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                />
                <input
                  type="number"
                  autoComplete="nope"
                  data-form-type="other"
                  min={0}
                  step="0.01"
                  value={expPaid}
                  onChange={(e) => setExpPaid(e.target.value)}
                  placeholder="已付（元）"
                  className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                />
              </div>

              <div className="flex items-center justify-between border-t border-hairline pt-3">
                <span className="text-[13px] text-muted tabular-nums">
                  共 {expenses.length} 笔账目
                </span>
                <button
                  type="submit"
                  disabled={savingExp || !expTitle.trim()}
                  className="h-9 shrink-0 whitespace-nowrap rounded-lg bg-accent px-4 text-[13px] font-medium text-white transition-opacity duration-150 disabled:opacity-40"
                >
                  {savingExp ? "保存中..." : "保存账目"}
                </button>
              </div>
            </form>

            {!hydrated ? (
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
                  <div
                    key={e.id}
                    className="flex items-center justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-medium text-ink">
                        {e.title}
                      </p>
                      <p className="mt-0.5 text-[13px] text-muted">
                        {e.category}
                        {e.vendorName ? ` · ${e.vendorName}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="shrink-0 text-right tabular-nums">
                        <p className="text-[15px] font-semibold text-ink">
                          已付 ¥{e.paidAmount.toLocaleString()}
                        </p>
                        <p className="text-[13px] text-muted">
                          尾款 ¥{e.pendingAmount.toLocaleString()}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteExpense(e.id)}
                        aria-label="删除账目"
                        className="flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-warn"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "checklists" && (
          <div className="space-y-5">
            {/* Inline Checklist Composer Card */}
            <form
              onSubmit={handleAddChecklist}
              autoComplete="off"
              className="space-y-3 rounded-xl border border-hairline bg-surface p-4"
            >
              <input
                type="text"
                autoComplete="off"
                data-form-type="other"
                required
                value={chkTitle}
                onChange={(e) => setChkTitle(e.target.value)}
                placeholder="新增验收项，例如：冷热水管打压 0.8MPa 保压 30 分钟"
                className="w-full bg-transparent text-[16px] font-medium text-ink outline-none placeholder:text-muted/70"
              />
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <select
                  required
                  value={chkStageId}
                  onChange={(e) => setChkStageId(e.target.value)}
                  className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-2.5 text-[15px] text-ink outline-none focus:border-accent"
                >
                  {stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  autoComplete="off"
                  data-form-type="other"
                  value={chkNotes}
                  onChange={(e) => setChkNotes(e.target.value)}
                  placeholder="备注 / 验收标准（选填）"
                  className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                />
              </div>
              <div className="flex items-center justify-between border-t border-hairline pt-3">
                <span className="text-[13px] text-muted tabular-nums">
                  已通过 {checklists.filter((c) => c.status === "passed").length}/
                  {checklists.length} 项
                </span>
                <button
                  type="submit"
                  disabled={savingChk || !chkTitle.trim() || !chkStageId}
                  className="h-9 shrink-0 whitespace-nowrap rounded-lg bg-accent px-4 text-[13px] font-medium text-white transition-opacity duration-150 disabled:opacity-40"
                >
                  {savingChk ? "保存中..." : "添加验收项"}
                </button>
              </div>
            </form>

            {!hydrated ? (
              <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-4">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="space-y-2 py-3.5">
                    <div className="h-4 w-2/3 animate-pulse rounded bg-subtle" />
                    <div className="h-3 w-1/3 animate-pulse rounded bg-subtle" />
                  </div>
                ))}
              </div>
            ) : checklists.length === 0 ? (
              <div className="rounded-xl border border-hairline bg-surface p-8 text-center text-[13px] text-muted">
                暂无验收项
              </div>
            ) : (
              <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-4">
                {checklists.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-2 py-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => toggleCheck(item)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    >
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                          item.status === "passed"
                            ? "border-done bg-done text-white"
                            : "border-hairline bg-canvas text-transparent"
                        }`}
                      >
                        {item.status === "passed" ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Circle className="h-3 w-3" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-[15px] ${
                            item.status === "passed"
                              ? "text-muted line-through"
                              : "text-ink"
                          }`}
                        >
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-[13px] text-muted">
                          {item.stageName}
                          {item.notes ? ` · ${item.notes}` : ""}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCheck(item.id)}
                      aria-label="删除验收项"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-subtle hover:text-warn"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "quotes" && (
          <div className="space-y-5">
            {/* Inline Quote Composer Card */}
            <form
              onSubmit={handleAddQuote}
              autoComplete="off"
              className="space-y-3 rounded-xl border border-hairline bg-surface p-4"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  autoComplete="off"
                  data-form-type="other"
                  required
                  value={qCategory}
                  onChange={(e) => setQCategory(e.target.value)}
                  placeholder="品类，例如：阳台封窗"
                  className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                />
                <input
                  type="number"
                  autoComplete="nope"
                  data-form-type="other"
                  min={0}
                  value={qAmount}
                  onChange={(e) => setQAmount(e.target.value)}
                  placeholder="报价（元）"
                  className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                />
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  autoComplete="nope"
                  data-form-type="other"
                  required
                  value={qVendor}
                  onChange={(e) => setQVendor(e.target.value)}
                  placeholder="商家 / 品牌名称"
                  className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                />
                <input
                  type="text"
                  autoComplete="nope"
                  data-form-type="other"
                  value={qContact}
                  onChange={(e) => setQContact(e.target.value)}
                  placeholder="联系人或门店（选填）"
                  className="h-10 min-w-0 rounded-lg border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-accent"
                />
              </div>
              <textarea
                rows={2}
                value={qSpecs}
                onChange={(e) => setQSpecs(e.target.value)}
                placeholder="核心配置与优缺点（例如：108系列、壁厚2.0mm、PA66隔热条...）"
                className="w-full resize-none rounded-lg border border-hairline bg-canvas p-3 text-[16px] text-ink outline-none focus:border-accent"
              />
              <div className="flex items-center justify-between border-t border-hairline pt-3">
                <span className="text-[13px] text-muted tabular-nums">
                  共 {quotes.length} 家比价记录
                </span>
                <button
                  type="submit"
                  disabled={savingQuote || !qCategory.trim() || !qVendor.trim()}
                  className="h-9 shrink-0 whitespace-nowrap rounded-lg bg-accent px-4 text-[13px] font-medium text-white transition-opacity duration-150 disabled:opacity-40"
                >
                  {savingQuote ? "保存中..." : "保存比价"}
                </button>
              </div>
            </form>

            {!hydrated ? (
              <div className="space-y-3">
                {[1, 2].map((n) => (
                  <div
                    key={n}
                    className="space-y-2 rounded-xl border border-hairline bg-surface p-4"
                  >
                    <div className="h-4 w-1/2 animate-pulse rounded bg-subtle" />
                    <div className="h-3.5 w-2/3 animate-pulse rounded bg-subtle" />
                  </div>
                ))}
              </div>
            ) : quotes.length === 0 ? (
              <div className="rounded-xl border border-hairline bg-surface p-8 text-center text-[13px] text-muted">
                暂无比价记录
              </div>
            ) : (
              <div className="space-y-3">
                {quotes.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-hairline bg-surface p-4"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-[15px] font-semibold text-ink">
                        {q.vendorName}
                        {q.status === "selected" ? "（已选定）" : ""}
                      </p>
                      <p className="text-[16px] font-semibold text-accent tabular-nums">
                        {q.quotedAmount != null
                          ? `¥${q.quotedAmount.toLocaleString()}`
                          : "待报价"}
                      </p>
                    </div>
                    <p className="mt-1 text-[13px] text-muted">
                      {q.category}
                      {q.contactInfo ? ` · ${q.contactInfo}` : ""}
                    </p>
                    {q.specsText && (
                      <p className="mt-2 text-[15px] text-ink">{q.specsText}</p>
                    )}
                    <div className="mt-3 flex items-center justify-end gap-3 border-t border-hairline pt-2.5">
                      {q.status !== "selected" && (
                        <button
                          type="button"
                          onClick={() => handleSelectAndConvert(q)}
                          className="inline-flex items-center gap-1 text-[13px] font-medium text-accent"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5" />
                          <span>选定并转入预算</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteQuote(q.id)}
                        className="text-[13px] text-muted hover:text-warn"
                      >
                        删除
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Room Manager Sheet */}
      <RoomManagerSheet
        open={roomSheetOpen}
        onClose={() => setRoomSheetOpen(false)}
        rooms={rooms}
        onChanged={reloadRooms}
      />
    </div>
  );
}
