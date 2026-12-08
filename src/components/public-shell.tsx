"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, GanttChart, Images, Lock } from "lucide-react";

const PUBLIC_NAV = [
  { href: "/", label: "日记", icon: BookOpen },
  { href: "/schedule", label: "排期", icon: GanttChart },
  { href: "/gallery", label: "图库", icon: Images },
];

export function PublicShell({
  children,
  siteName,
  isAuthed,
}: {
  children: React.ReactNode;
  siteName: string;
  isAuthed: boolean;
}) {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      {/* Compact single-line top bar */}
      <header className="sticky top-0 z-30 border-b border-hairline bg-[var(--nav-bg)] pt-safe backdrop-blur-md">
        <div className="mx-auto flex h-[54px] max-w-4xl items-center justify-between px-4 md:px-6">
          <Link
            href={isAuthed ? "/?view=public" : "/"}
            className="flex items-center gap-2.5 text-[20px] font-semibold tracking-[-0.03em] text-ink"
          >
            <img
              src="/logo.svg"
              alt=""
              className="h-7 w-7 rounded-md object-contain"
            />
            <span>{siteName}</span>
          </Link>

          {/* Desktop inline navigation */}
          <nav
            aria-label="主导航"
            className="hidden items-center gap-7 md:flex"
          >
            {PUBLIC_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`text-[13px] font-medium transition-colors duration-150 ${
                  isActive(item.href)
                    ? "text-accent"
                    : "text-muted hover:text-ink"
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <Link
            href={isAuthed ? "/studio/year" : "/login"}
            aria-label={isAuthed ? "进入工作台" : "管理员登录"}
            className="flex h-11 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink"
          >
            <Lock className="h-4 w-4" />
            <span>{isAuthed ? "工作台" : "登录"}</span>
          </Link>
        </div>
      </header>

      <main
        key={pathname}
        className="animate-tab-enter mx-auto w-full max-w-4xl flex-1 px-4 pt-5 pb-tabbar md:px-6 md:pb-12"
      >
        {children}
      </main>

      {/* Mobile-first bottom tab bar */}
      <nav
        aria-label="移动端主导航"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-hairline bg-[var(--nav-bg)] pb-safe backdrop-blur-md md:hidden"
      >
        <div className="grid h-[56px] grid-cols-3">
          {PUBLIC_NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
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
    </div>
  );
}
