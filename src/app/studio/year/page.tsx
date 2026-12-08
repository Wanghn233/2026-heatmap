import { Suspense } from "react";
import { StudioHeatmap } from "@/components/studio-heatmap";

export default function StudioYearPage() {
  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
          年度热力图
        </h1>
      </div>

      <Suspense
        fallback={
          <div className="h-64 animate-pulse rounded-xl border border-hairline bg-surface" />
        }
      >
        <StudioHeatmap />
      </Suspense>
    </div>
  );
}
