"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Loader2,
  NotebookPen,
  Receipt,
  StickyNote,
  Utensils,
} from "lucide-react";
import {
  clearSharedPayloadCache,
  readSharedPayloadFromCache,
  setPendingShareHandoff,
  type ShareDestination,
  type SharedPayload,
} from "@/lib/share-target";

type PreviewItem = {
  name: string;
  url: string;
};

const DESTINATIONS: Array<{
  id: ShareDestination;
  label: string;
  desc: string;
  href: string;
  icon: typeof Utensils;
}> = [
  {
    id: "meal",
    label: "发食记",
    desc: "带图进入今日三餐打卡",
    href: "/studio/weight?tab=meals&action=new-meal&from=share",
    icon: Utensils,
  },
  {
    id: "diary",
    label: "写施工日记",
    desc: "带图记录现场进展与验收",
    href: "/studio/renovation?tab=diary&action=new-diary&from=share",
    icon: NotebookPen,
  },
  {
    id: "memo",
    label: "记备忘",
    desc: "存入随手记与标签流",
    href: "/studio/memos?action=new&from=share",
    icon: StickyNote,
  },
  {
    id: "expense",
    label: "记一笔凭证",
    desc: "作为装修账目收据/合同凭证",
    href: "/studio/renovation?tab=budget&action=new&from=share",
    icon: Receipt,
  },
];

export default function StudioSharePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<SharedPayload | null>(null);
  const [previews, setPreviews] = useState<PreviewItem[]>([]);

  useEffect(() => {
    let active = true;
    const urls: string[] = [];

    readSharedPayloadFromCache()
      .then((data) => {
        if (!active) return;
        setPayload(data);
        if (data && data.files.length > 0) {
          const next = data.files.map((file) => {
            const url = URL.createObjectURL(file);
            urls.push(url);
            return { name: file.name, url };
          });
          setPreviews(next);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const handleDispatch = async (dest: (typeof DESTINATIONS)[number]) => {
    if (!payload) return;
    setPendingShareHandoff(dest.id, payload);
    await clearSharedPayloadCache();
    router.replace(dest.href);
  };

  const handleCancel = async () => {
    await clearSharedPayloadCache();
    router.replace("/studio");
  };

  const combinedText = [payload?.title, payload?.text, payload?.url]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between border-b border-hairline pb-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
            收到系统分享
          </h1>
          <p className="mt-0.5 text-[13px] text-muted">
            选择要存入的位置，照片会自动带入表单
          </p>
        </div>
        <button
          type="button"
          onClick={handleCancel}
          className="inline-flex h-9 items-center gap-1 rounded-lg border border-hairline bg-surface px-3 text-[13px] font-medium text-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>取消</span>
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-hairline bg-surface p-10 text-[14px] text-muted">
          <Loader2 className="h-4 w-4 animate-spin text-accent" />
          <span>正在读取分享内容...</span>
        </div>
      ) : !payload ? (
        <div className="space-y-3 rounded-xl border border-hairline bg-surface p-8 text-center">
          <p className="text-[14px] text-muted">
            没有检测到待处理的分享照片，你可以直接从系统相册点「分享 → 拾光志」进入。
          </p>
          <button
            type="button"
            onClick={() => router.replace("/studio")}
            className="h-9 rounded-lg bg-accent px-4 text-[13px] font-medium text-white"
          >
            返回工作台
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-3 rounded-xl border border-hairline bg-surface p-4">
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-medium text-ink">
                已接收 {payload.files.length} 张照片
              </span>
              <span className="text-muted tabular-nums">
                {payload.files.length > 0
                  ? `${(
                      payload.files.reduce((s, f) => s + f.size, 0) /
                      (1024 * 1024)
                    ).toFixed(1)} MB`
                  : "纯文本"}
              </span>
            </div>

            {previews.length > 0 && (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {previews.map((item, idx) => (
                  <div
                    key={`${item.name}-${idx}`}
                    className="aspect-square overflow-hidden rounded-lg border border-hairline bg-subtle"
                  >
                    <img
                      src={item.url}
                      alt={item.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                ))}
              </div>
            )}

            {combinedText && (
              <p className="rounded-lg bg-canvas px-3 py-2 text-[14px] text-ink">
                {combinedText}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {DESTINATIONS.map((dest) => {
              const Icon = dest.icon;
              return (
                <button
                  key={dest.id}
                  type="button"
                  onClick={() => handleDispatch(dest)}
                  className="flex items-center gap-3.5 rounded-xl border border-hairline bg-surface p-4 text-left transition-colors duration-150 hover:border-accent hover:bg-accent-soft/30 active:scale-[0.99]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold text-ink">
                      {dest.label}
                    </p>
                    <p className="mt-0.5 text-[13px] text-muted">{dest.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
