"use client";

import { useMemo, useState } from "react";
import { Rocket, Send, SmilePlus, X } from "lucide-react";
import type {
  CommentItem,
  InteractionTargetType,
  ReactionItem,
} from "@/lib/interactions";

const PRESET_EMOJIS = ["❤️", "👍", "😋", "🔥", "🎉", "🥹", "👏", "✨"];

export function SocialBar({
  targetType,
  targetId,
  initialReactions = [],
  initialComments = [],
  currentUserId,
  user1Name,
  user2Name,
  dbConnected = true,
}: {
  targetType: InteractionTargetType;
  targetId: number;
  initialReactions?: ReactionItem[];
  initialComments?: CommentItem[];
  currentUserId: "user1" | "user2";
  user1Name: string;
  user2Name: string;
  dbConnected?: boolean;
}) {
  const [reactions, setReactions] = useState<ReactionItem[]>(initialReactions);
  const [boosts, setBoosts] = useState<CommentItem[]>(initialComments);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [customEmoji, setCustomEmoji] = useState("");
  const [boostOpen, setBoostOpen] = useState(false);
  const [boostText, setBoostText] = useState("");
  const [submittingBoost, setSubmittingBoost] = useState(false);

  const userName = (uid: string) => (uid === "user2" ? user2Name : user1Name);

  const groupedReactions = useMemo(() => {
    const map = new Map<
      string,
      { emoji: string; count: number; mine: boolean; names: string[] }
    >();
    for (const r of reactions) {
      const entry = map.get(r.emoji) ?? {
        emoji: r.emoji,
        count: 0,
        mine: false,
        names: [],
      };
      entry.count += 1;
      if (r.userId === currentUserId) entry.mine = true;
      entry.names.push(userName(r.userId));
      map.set(r.emoji, entry);
    }
    return Array.from(map.values());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reactions, currentUserId, user1Name, user2Name]);

  const toggleReaction = async (rawEmoji: string) => {
    const emoji = rawEmoji.trim();
    if (!emoji) return;

    const existing = reactions.find(
      (r) => r.userId === currentUserId && r.emoji === emoji,
    );

    if (existing) {
      setReactions((prev) => prev.filter((r) => r.id !== existing.id));
    } else {
      const tempId = -Date.now();
      setReactions((prev) => [
        ...prev,
        { id: tempId, userId: currentUserId, emoji },
      ]);
    }

    setPickerOpen(false);
    setCustomEmoji("");

    if (!dbConnected) return;

    try {
      const res = await fetch("/api/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_reaction",
          targetType,
          targetId,
          emoji,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.added && data.reaction) {
        setReactions((prev) =>
          prev.map((r) =>
            r.id < 0 && r.userId === currentUserId && r.emoji === emoji
              ? data.reaction
              : r,
          ),
        );
      }
    } catch {
      // keep optimistic state
    }
  };

  const handleAddBoost = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = boostText.trim();
    if (!content) return;

    setSubmittingBoost(true);
    try {
      if (dbConnected) {
        const res = await fetch("/api/interactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "add_comment",
            targetType,
            targetId,
            content,
            isBoost: true,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.comment) {
          setBoosts((prev) => [...prev, data.comment]);
        }
      } else {
        setBoosts((prev) => [
          ...prev,
          {
            id: Date.now(),
            userId: currentUserId,
            content,
            isBoost: true,
            createdAt: new Date().toISOString(),
          },
        ]);
      }
      setBoostText("");
      setBoostOpen(false);
    } finally {
      setSubmittingBoost(false);
    }
  };

  const handleDeleteBoost = async (commentId: number) => {
    setBoosts((prev) => prev.filter((c) => c.id !== commentId));
    if (dbConnected) {
      await fetch(`/api/interactions?commentId=${commentId}`, {
        method: "DELETE",
      }).catch(() => {});
    }
  };

  return (
    <div className="mt-3 space-y-2.5 border-t border-hairline pt-2.5">
      {/* Reactions + Boost trigger */}
      <div className="flex flex-wrap items-center gap-1.5">
        {groupedReactions.map((g) => (
          <button
            key={g.emoji}
            type="button"
            title={g.names.join("、")}
            onClick={() => toggleReaction(g.emoji)}
            className={`inline-flex h-7 items-center gap-1 rounded-full border px-2 text-[13px] transition-colors duration-150 ${
              g.mine
                ? "border-accent bg-accent-soft text-accent"
                : "border-hairline bg-canvas text-ink hover:border-accent/50"
            }`}
          >
            <span className="leading-none">{g.emoji}</span>
            <span className="text-[12px] font-medium tabular-nums">
              {g.count}
            </span>
          </button>
        ))}

        <button
          type="button"
          onClick={() => setPickerOpen((v) => !v)}
          aria-label="添加表情点赞"
          className={`inline-flex h-7 items-center gap-1 rounded-full border px-2 text-[12px] transition-colors duration-150 ${
            pickerOpen
              ? "border-accent bg-accent-soft text-accent"
              : "border-hairline bg-canvas text-muted hover:text-ink"
          }`}
        >
          <SmilePlus className="h-3.5 w-3.5" />
          <span>赞</span>
        </button>

        <button
          type="button"
          onClick={() => setBoostOpen((v) => !v)}
          aria-label="Boost"
          className={`inline-flex h-7 items-center gap-1 rounded-full border px-2 text-[12px] transition-colors duration-150 ${
            boostOpen
              ? "border-accent bg-accent-soft text-accent"
              : "border-hairline bg-canvas text-muted hover:text-ink"
          }`}
        >
          <Rocket className="h-3.5 w-3.5" />
          <span>Boost{boosts.length > 0 ? ` ${boosts.length}` : ""}</span>
        </button>
      </div>

      {/* Inline Emoji Picker (Presets + Custom Emoji input) */}
      {pickerOpen && (
        <div className="space-y-2 rounded-lg border border-hairline bg-canvas p-2.5">
          <div className="flex flex-wrap items-center gap-1">
            {PRESET_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => toggleReaction(em)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[17px] transition-transform duration-150 hover:bg-subtle active:scale-90"
              >
                {em}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={customEmoji}
              onChange={(e) => setCustomEmoji(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  toggleReaction(customEmoji);
                }
              }}
              placeholder="输入任意自定义 Emoji..."
              className="h-9 min-w-0 flex-1 rounded-md border border-hairline bg-surface px-2.5 text-[15px] text-ink outline-none focus:border-accent"
            />
            <button
              type="button"
              disabled={!customEmoji.trim()}
              onClick={() => toggleReaction(customEmoji)}
              className="h-9 shrink-0 whitespace-nowrap rounded-md bg-accent px-3 text-[13px] font-medium text-white disabled:opacity-40"
            >
              贴上
            </button>
          </div>
        </div>
      )}

      {/* Existing Boosts */}
      {boosts.length > 0 && (
        <div className="space-y-1.5">
          {boosts.map((c) => (
            <div
              key={c.id}
              className="flex items-start justify-between gap-2 rounded-lg border border-accent/20 bg-accent-soft/50 px-2.5 py-1.5 text-[13px]"
            >
              <div className="min-w-0 flex-1 leading-relaxed">
                <span className="font-medium text-ink">
                  {userName(c.userId)}：
                </span>
                <span className="break-words text-ink/90">{c.content}</span>
              </div>
              <button
                type="button"
                onClick={() => handleDeleteBoost(c.id)}
                aria-label="删除 Boost"
                className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted hover:text-warn"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Inline Boost Composer */}
      {boostOpen && (
        <form onSubmit={handleAddBoost} className="flex items-center gap-1.5">
          <input
            type="text"
            value={boostText}
            onChange={(e) => setBoostText(e.target.value)}
            placeholder="发一条 Boost..."
            className="h-9 min-w-0 flex-1 rounded-lg border border-hairline bg-canvas px-3 text-[15px] text-ink outline-none focus:border-accent"
          />
          <button
            type="submit"
            disabled={submittingBoost || !boostText.trim()}
            aria-label="发送 Boost"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-white disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      )}
    </div>
  );
}
