import { StudioMemos } from "@/components/studio-memos";

export default function StudioMemosPage() {
  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
          备忘录
        </h1>
      </div>

      <StudioMemos />
    </div>
  );
}
