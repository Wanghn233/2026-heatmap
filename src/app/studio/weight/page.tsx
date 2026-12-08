import { Suspense } from "react";
import { HealthWorkspace } from "@/components/health-workspace";

export default function StudioWeightPage() {
  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
          食记与体重
        </h1>
      </div>

      <Suspense
        fallback={
          <div className="h-32 animate-pulse rounded-xl border border-hairline bg-surface" />
        }
      >
        <HealthWorkspace />
      </Suspense>
    </div>
  );
}
