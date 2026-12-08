import { Suspense } from "react";
import { RenovationWorkspace } from "@/components/renovation-workspace";

export default function StudioRenovationPage() {
  return (
    <Suspense
      fallback={
        <div className="h-32 animate-pulse rounded-xl border border-hairline bg-surface" />
      }
    >
      <RenovationWorkspace />
    </Suspense>
  );
}
