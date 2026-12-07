import { DEMO_WEIGHTS } from "@/lib/demo-data";

export default function StudioWeightPage() {
  const latest = DEMO_WEIGHTS[0];
  const oldest = DEMO_WEIGHTS[DEMO_WEIGHTS.length - 1];
  const delta = Number((latest.weightKg - oldest.weightKg).toFixed(1));

  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
          体重与体脂记录
        </h1>
        <p className="mt-1 text-[13px] text-muted">
          兼容原 year 云麦自动推送接口 · 本地演示数据
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-hairline bg-surface p-4">
          <p className="text-[13px] text-muted">最新体重（晨起）</p>
          <p className="mt-1 text-[22px] font-semibold text-ink tabular-nums">
            {latest.weightKg} kg
          </p>
        </div>
        <div className="rounded-xl border border-hairline bg-surface p-4">
          <p className="text-[13px] text-muted">近 5 次变化</p>
          <p className="mt-1 text-[22px] font-semibold text-done tabular-nums">
            {delta > 0 ? `+${delta}` : delta} kg
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-hairline bg-surface">
        <table className="w-full text-left text-[13px] tabular-nums">
          <thead className="border-b border-hairline bg-subtle/60 text-muted">
            <tr>
              <th className="px-4 py-2.5 font-medium">日期</th>
              <th className="px-4 py-2.5 font-medium">时间</th>
              <th className="px-4 py-2.5 font-medium">体重</th>
              <th className="px-4 py-2.5 font-medium">阻抗</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {DEMO_WEIGHTS.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 text-ink">{r.measuredDate}</td>
                <td className="px-4 py-3 text-muted">{r.measuredTime.slice(0, 5)}</td>
                <td className="px-4 py-3 font-medium text-ink">{r.weightKg} kg</td>
                <td className="px-4 py-3 text-muted">{r.impedance ?? "-"} Ω</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
