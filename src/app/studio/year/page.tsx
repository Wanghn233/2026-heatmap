import { StudioHeatmap } from "@/components/studio-heatmap";

export default function StudioYearPage() {
  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
          年度热力图
        </h1>
        <p className="mt-1 text-[13px] text-muted">
          2026 全年日程热力图 · 点击格子管理当日 TODO / DONE / GIVE UP 与关联备忘
        </p>
      </div>

      <StudioHeatmap />
    </div>
  );
}
