"use client";

import { useMemo, useState } from "react";
import { Calendar, Globe, Lock, Pin, Search } from "lucide-react";
import { DEMO_MEMOS, DEMO_TODAY, type DemoMemo } from "@/lib/demo-data";

function addDays(ymd: string, days: number): string {
  const ts = Date.parse(`${ymd}T00:00:00Z`) + days * 86400000;
  const d = new Date(ts);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export function StudioMemos({
  initialMemos = DEMO_MEMOS,
}: {
  initialMemos?: DemoMemo[];
}) {
  const [memos, setMemos] = useState<DemoMemo[]>(initialMemos);
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string>("全部");

  // Quick-capture state
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [draftDate, setDraftDate] = useState<string | null>(null);
  const [draftPinned, setDraftPinned] = useState(false);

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

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const content = draftContent.trim();
    if (!content) return;

    const extractedTags = Array.from(content.matchAll(/#([^\s#]+)/g)).map(
      (m) => m[1],
    );

    setMemos((prev) => [
      {
        id: Date.now(),
        title: draftTitle.trim() || undefined,
        content,
        tags: extractedTags.length > 0 ? extractedTags : ["随手记"],
        memoDate: draftDate,
        isPinned: draftPinned,
        isPublic: false,
        updatedAt: DEMO_TODAY,
      },
      ...prev,
    ]);

    setDraftTitle("");
    setDraftContent("");
    setDraftDate(null);
    setDraftPinned(false);
  };

  const togglePin = (id: number) => {
    setMemos((prev) =>
      prev.map((m) => (m.id === id ? { ...m, isPinned: !m.isPinned } : m)),
    );
  };

  const quickSetMemoDate = (id: number, date: string | null) => {
    setMemos((prev) =>
      prev.map((m) => (m.id === id ? { ...m, memoDate: date } : m)),
    );
  };

  const tomorrow = addDays(DEMO_TODAY, 1);
  const nextWeekend = addDays(DEMO_TODAY, 6);

  return (
    <div className="space-y-5">
      {/* Quick-capture composer with one-tap date shortcuts */}
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-hairline bg-surface p-4"
      >
        <input
          type="text"
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
          placeholder="标题（可选，学习笔记建议填标题）"
          className="w-full bg-transparent text-[16px] font-medium text-ink outline-none placeholder:text-muted/70"
        />
        <textarea
          rows={3}
          value={draftContent}
          onChange={(e) => setDraftContent(e.target.value)}
          placeholder="随手记一条，输入 #标签 自动归类..."
          className="mt-2 w-full resize-none bg-transparent text-[16px] text-ink outline-none placeholder:text-muted/70"
        />

        {/* One-tap date shortcut bar -> syncs to Year Heatmap */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: "今天", value: DEMO_TODAY },
              { label: "明天", value: tomorrow },
              { label: "下周六", value: nextWeekend },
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
          </div>

          <button
            type="submit"
            disabled={!draftContent.trim()}
            className="h-9 rounded-lg bg-accent px-4 text-[13px] font-medium text-white transition-opacity duration-150 disabled:opacity-40"
          >
            保存备忘
          </button>
        </div>
      </form>

      {/* Search + Tag rail */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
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

      {/* Memo stream */}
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
              <button
                type="button"
                onClick={() => togglePin(memo.id)}
                aria-label={memo.isPinned ? "取消置顶" : "置顶"}
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 ${
                  memo.isPinned
                    ? "bg-accent-soft text-accent"
                    : "text-muted hover:bg-subtle hover:text-ink"
                }`}
              >
                <Pin className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-2.5 text-[13px] text-muted">
              <div className="flex flex-wrap items-center gap-3">
                <span>{memo.tags.map((t) => `#${t}`).join("  ")}</span>
                <span className="inline-flex items-center gap-1">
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
                </span>
              </div>

              <button
                type="button"
                onClick={() =>
                  quickSetMemoDate(
                    memo.id,
                    memo.memoDate ? null : DEMO_TODAY,
                  )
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
          </article>
        ))}
      </div>
    </div>
  );
}
