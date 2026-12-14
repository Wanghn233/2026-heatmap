import Link from "next/link";
import { ChevronRight, Scale } from "lucide-react";

const TOOL_CARDS = [
  {
    href: "/studio/tools/unit-price",
    name: "单价对比计算器",
    desc: "支持套装多规格累加、单位归一化、预算反算与多组比价本地保存",
    badge: "本地缓存",
    icon: Scale,
  },
];

export default function StudioToolsPage() {
  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink">
          工具箱
        </h1>
        <p className="mt-1 text-[13px] text-muted">
          日常顺手小工具，数据仅保存在当前浏览器
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TOOL_CARDS.map((tool) => {
          const Icon = tool.icon;
          return (
            <Link
              key={tool.href}
              href={tool.href}
              prefetch={true}
              className="group flex items-start gap-3.5 rounded-xl border border-hairline bg-surface p-4 transition-colors duration-150 hover:border-accent"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[16px] font-semibold text-ink group-hover:text-accent">
                    {tool.name}
                  </h2>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-accent" />
                </div>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">
                  {tool.desc}
                </p>
                <span className="mt-2.5 inline-block rounded-md bg-subtle px-2 py-0.5 text-[11px] font-medium text-muted">
                  {tool.badge}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
