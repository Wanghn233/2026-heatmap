"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDays,
  CheckSquare,
  ExternalLink,
  Hammer,
  LayoutDashboard,
  LogOut,
  NotebookPen,
  Plus,
  Receipt,
  StickyNote,
  Utensils,
  Wrench,
} from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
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
    items: [
      { href: "/studio/renovation", label: "装修总控", icon: Hammer },
    ],
  },
];

const QUICK_ACTIONS = [
  {
    href: "/studio/weight?tab=meals&action=new-meal",
    label: "写一条食记",
    desc: "拍下今天吃了什么，支持两人一起吃共享",
    icon: Utensils,
  },
  {
    href: "/studio/renovation?action=new-diary",
    label: "写施工日记",
    desc: "记录施工进度与现场照片",
    icon: NotebookPen,
  },
  {
    href: "/studio/memos?action=new",
    label: "记一条备忘",
    desc: "随手记尺寸、电话、色号或灵感",
    icon: StickyNote,
  },
  {
    href: "/studio/renovation?tab=budget&action=new",
    label: "记一笔账",
    desc: "登记定金、尾款与支出明细",
    icon: Receipt,
  },
  {
    href: "/studio/year?action=today",
    label: "加今日待办",
    desc: "快速写入热力图今日 TODO",
    icon: CheckSquare,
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
  const [quickOpen, setQuickOpen] = useState(false);
  const [fabVisible, setFabVisible] = useState(true);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    setFabVisible(true);
    lastScrollYRef.current = window.scrollY;
  }, [pathname]);

  useEffect(() => {
    const handleScroll = () => {
      const currentY = Math.max(window.scrollY, 0);
      const maxScroll = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        0,
      );

      if (currentY <= 32) {
        setFabVisible(true);
        lastScrollYRef.current = currentY;
        return;
      }

      // Ignore iOS elastic overscroll bounce at the very bottom
      if (maxScroll > 0 && currentY >= maxScroll - 8) {
        lastScrollYRef.current = currentY;
        return;
      }

      const delta = currentY - lastScrollYRef.current;
      if (Math.abs(delta) < 10) return;

      if (delta > 0 && currentY > 48) {
        setFabVisible(false);
      } else if (delta < 0) {
        setFabVisible(true);
      }
      lastScrollYRef.current = currentY;
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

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

      {/* Floating single-thumb quick capture button (hides on scroll down) */}
      <button
        type="button"
        onClick={() => setQuickOpen(true)}
        aria-label="快捷记录"
        aria-hidden={!fabVisible}
        tabIndex={fabVisible ? 0 : -1}
        className={`fixed right-4 bottom-[calc(72px+env(safe-area-inset-bottom,0px))] z-40 flex h-13 w-13 items-center justify-center rounded-full bg-accent text-white shadow-lg transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 md:right-7 md:bottom-7 ${
          fabVisible
            ? "translate-y-0 scale-100 opacity-100"
            : "pointer-events-none translate-y-16 scale-75 opacity-0"
        }`}
      >
        <Plus className="h-6 w-6" />
      </button>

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

      {/* Draggable 2D Co-Raised Virtual Pet */}
      <VirtualPet />

      {/* Quick capture Bottom Sheet */}
      <BottomSheet
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        title="快捷记录"
      >
        <div className="divide-y divide-hairline">
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.href}
                href={action.href}
                onClick={() => setQuickOpen(false)}
                className="flex min-h-[60px] items-center gap-3.5 py-3 transition-colors duration-150 hover:text-accent"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-subtle text-ink">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium text-ink">
                    {action.label}
                  </span>
                  <span className="block text-[13px] text-muted">
                    {action.desc}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
}
