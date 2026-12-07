import { StudioMemos } from "@/components/studio-memos";

export default function StudioMemosPage() {
  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
          备忘录与知识卡片
        </h1>
        <p className="mt-1 text-[13px] text-muted">
          输入 #标签 自动归类 · 一键设快捷日期自动同步到年度热力图
        </p>
      </div>

      <StudioMemos />
    </div>
  );
}
