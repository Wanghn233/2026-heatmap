"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDays,
  ExternalLink,
  Hammer,
  LayoutDashboard,
  LogOut,
  StickyNote,
  Utensils,
  Wrench,
} from "lucide-react";
import { VirtualPet } from "@/components/virtual-pet";
import {
  clearAllLocalCaches,
  clearServiceWorkerPrivateCaches,
} from "@/lib/local-cache";

const MOBILE_TABS = [
  { href: "/studio/year", label: "热力图", icon: CalendarDays },
  { href: "/studio", label: "今日", icon: LayoutDashboard, exact: true },
  { href: "/studio/tools", label: "工具", icon: Wrench },
  { href: "/studio/memos", label: "备忘", icon: StickyNote },
  { href: "/studio/renovation", label: "装修", icon: Hammer },
];

const DESKTOP_GROUPS = [
  {
    title: "日常空间",
    items: [
      { href: "/studio/year", label: "年度热力图", icon: CalendarDays },
      { href: "/studio", label: "今日总览", icon: LayoutDashboard, exact: true },
      { href: "/studio/tools", label: "工具箱", icon: Wrench },
      { href: "/studio/memos", label: "备忘录", icon: StickyNote },
      { href: "/studio/weight", label: "食记与体重", icon: Utensils },
    ],
  },
  {
    title: "装修管理",
    items: [{ href: "/studio/renovation", label: "装修总控", icon: Hammer }],
  },
];

export function StudioShell({
  children,
  siteName,
}: {
  children: React.ReactNode;
  siteName: string;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname.startsWith(href);

  const handleLogout = async () => {
    clearAllLocalCaches();
    clearServiceWorkerPrivateCaches();
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  };

  return (
    <div className="flex min-h-dvh bg-canvas">
      {/* Desktop compact left sidebar */}
      <aside className="hidden w-[216px] shrink-0 flex-col border-r border-hairline bg-surface md:flex">
        <div className="flex h-[54px] items-center justify-between border-b border-hairline px-5">
          <Link
            href="/studio/year"
            replace
            className="text-[16px] font-semibold tracking-[-0.02em] text-ink"
          >
            {siteName}
          </Link>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          {DESKTOP_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-2.5 pb-1 text-[13px] font-medium text-muted">
                {group.title}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href, item.exact);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={true}
                    replace
                    className={`flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-[15px] font-medium transition-colors duration-150 ${
                      active
                        ? "bg-accent-soft text-accent"
                        : "text-ink hover:bg-subtle"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="space-y-1 border-t border-hairline p-3">
          <Link
            href="/?view=public"
            className="flex h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink"
          >
            <ExternalLink className="h-4 w-4" />
            <span>查看公开主页</span>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink"
          >
            <LogOut className="h-4 w-4" />
            <span>退出登录</span>
          </button>
        </div>
      </aside>

      {/* Main content column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top header */}
        <header className="sticky top-0 z-30 border-b border-hairline bg-[var(--nav-bg)] pt-safe backdrop-blur-md md:hidden">
          <div className="flex h-[52px] items-center justify-between px-4">
            <Link
              href="/studio/year"
              replace
              className="text-[18px] font-semibold tracking-[-0.02em] text-ink"
            >
              工作台
            </Link>
            <div className="flex items-center gap-1">
              <Link
                href="/?view=public"
                aria-label="查看公开主页"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
              >
                <ExternalLink className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                aria-label="退出登录"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <main
          key={pathname}
          className="animate-tab-enter mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-tabbar md:px-8 md:py-7"
        >
          {children}
        </main>
      </div>

      {/* Mobile bottom 5-tab bar */}
      <nav
        aria-label="工作台导航"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-[var(--nav-bg)] pb-safe backdrop-blur-md md:hidden"
      >
        <div className="grid h-[56px] grid-cols-5">
          {MOBILE_TABS.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                replace
                className={`flex flex-col items-center justify-center gap-1 text-[13px] font-medium transition-colors duration-150 ${
                  active ? "text-accent" : "text-muted"
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.1 : 1.75} />
                <span className="leading-none">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Draggable 2D Virtual Pet (replaces floating '+' FAB with radial quick-action menu) */}
      <VirtualPet />
    </div>
  );
}
