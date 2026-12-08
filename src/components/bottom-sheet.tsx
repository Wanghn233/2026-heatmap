"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

type BottomSheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: "default" | "fullscreen";
  children: React.ReactNode;
};

/**
 * Mobile-first Bottom Sheet rendered via Portal into document.body so its
 * z-50 stacking context always sits above the floating FAB (z-40) and tab bar (z-30),
 * even when ancestor containers apply CSS transform animations.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  size = "default",
  children,
}: BottomSheetProps) {
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf1 = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(raf1);
    }

    setVisible(false);
    const timer = window.setTimeout(() => setMounted(false), 230);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!mounted) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mounted, onClose]);

  if (!mounted || typeof document === "undefined") return null;

  const isFullscreen = size === "fullscreen";

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center md:items-stretch md:justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Backdrop fade */}
      <div
        onClick={onClose}
        className={`fixed inset-0 bg-black/40 transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          visible ? "opacity-100" : "opacity-0"
        }`}
      />

      {/* Panel slide */}
      <div
        className={`relative z-10 flex w-full flex-col overflow-hidden bg-surface pb-safe shadow-xl transition-[transform,opacity] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isFullscreen
            ? "h-dvh max-h-dvh rounded-none pt-safe md:w-[560px] md:border-l md:border-hairline md:pt-0"
            : "max-h-[88dvh] rounded-t-2xl border-t border-hairline md:h-dvh md:max-h-none md:w-[420px] md:rounded-none md:border-t-0 md:border-l"
        } ${
          visible
            ? "translate-y-0 opacity-100 md:translate-x-0"
            : "translate-y-full opacity-95 md:translate-y-0 md:translate-x-full"
        }`}
      >
        {!isFullscreen && (
          <div className="flex shrink-0 justify-center pt-2.5 pb-1 md:hidden">
            <span className="h-1 w-9 rounded-full bg-hairline" />
          </div>
        )}

        <div className="flex shrink-0 items-center justify-between border-b border-hairline px-5 py-3.5">
          <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-ink">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-5 py-4"
          style={{ WebkitOverflowScrolling: "touch" }}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
