import { GanttChart } from "@/components/gantt-chart";
import { DEMO_STAGES } from "@/lib/demo-data";

export default function PublicSchedulePage() {
  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink md:text-[26px]">
          装修工期甘特图
        </h1>
        <p className="mt-1 text-[13px] text-muted">
          单指横向滑动时间轴，点击任意工序条查看计划/实际工期与关联施工日记
        </p>
      </div>

      <GanttChart stages={DEMO_STAGES} />
    </div>
  );
}
