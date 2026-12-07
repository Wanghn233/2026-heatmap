"use client";

import { useState } from "react";
import { Check, Circle } from "lucide-react";
import { GanttChart } from "@/components/gantt-chart";
import {
  DEMO_CHECKLISTS,
  DEMO_EXPENSES,
  DEMO_QUOTES,
  DEMO_STAGES,
} from "@/lib/demo-data";

type SubTab = "gantt" | "budget" | "checklists" | "quotes";

const TABS: { key: SubTab; label: string }[] = [
  { key: "gantt", label: "甘特排期" },
  { key: "budget", label: "预算记账" },
  { key: "checklists", label: "验收清单" },
  { key: "quotes", label: "商家比价" },
];

export default function StudioRenovationPage() {
  const [tab, setTab] = useState<SubTab>("gantt");
  const [checklists, setChecklists] = useState(DEMO_CHECKLISTS);

  const totalBudget = DEMO_EXPENSES.reduce((s, e) => s + e.budgetAmount, 0);
  const totalPaid = DEMO_EXPENSES.reduce((s, e) => s + e.paidAmount, 0);
  const totalPending = DEMO_EXPENSES.reduce((s, e) => s + e.pendingAmount, 0);

  const toggleCheck = (id: number) => {
    setChecklists((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, status: c.status === "passed" ? "pending" : "passed" }
          : c,
      ),
    );
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
          装修总控
        </h1>
        <p className="mt-1 text-[13px] text-muted">
          甘特排期、预算账目、验收清单与商家比价一体化演示
        </p>
      </div>

      {/* Connected segmented tab control */}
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

      {tab === "gantt" && <GanttChart stages={DEMO_STAGES} />}

      {tab === "budget" && (
        <div className="space-y-4">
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

          <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-4">
            {DEMO_EXPENSES.map((e) => (
              <div
                key={e.id}
                className="flex items-center justify-between gap-3 py-3.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-medium text-ink">
                    {e.title}
                  </p>
                  <p className="mt-0.5 text-[13px] text-muted">
                    {e.category} · {e.vendorName}
                  </p>
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <p className="text-[15px] font-semibold text-ink">
                    已付 ¥{e.paidAmount.toLocaleString()}
                  </p>
                  <p className="text-[13px] text-muted">
                    尾款 ¥{e.pendingAmount.toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "checklists" && (
        <div className="divide-y divide-hairline rounded-xl border border-hairline bg-surface px-4">
          {checklists.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleCheck(item.id)}
              className="flex w-full items-start gap-3 py-3.5 text-left"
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
          ))}
        </div>
      )}

      {tab === "quotes" && (
        <div className="space-y-3">
          {DEMO_QUOTES.map((q) => (
            <div
              key={q.id}
              className="rounded-xl border border-hairline bg-surface p-4"
            >
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[15px] font-semibold text-ink">
                  {q.vendorName}
                </p>
                <p className="text-[16px] font-semibold text-accent tabular-nums">
                  ¥{q.quotedAmount.toLocaleString()}
                </p>
              </div>
              <p className="mt-1 text-[13px] text-muted">{q.category}</p>
              <p className="mt-2 text-[15px] text-ink">{q.specs}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
