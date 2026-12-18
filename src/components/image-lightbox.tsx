"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

export type LightboxImage = {
  url: string;
  caption?: string | null;
};

export function ImageLightbox({
  images,
  index,
  onClose,
  onIndexChange,
}: {
  images: LightboxImage[];
  index: number | null;
  onClose: () => void;
  onIndexChange?: (next: number) => void;
}) {
  const [internalIndex, setInternalIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [mounted, setMounted] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isOpen = index !== null && images.length > 0;
  const activeIndex = Math.min(
    Math.max(index ?? internalIndex, 0),
    Math.max(images.length - 1, 0),
  );

  useEffect(() => {
    if (index !== null) {
      setInternalIndex(index);
      setZoomed(false);
    }
  }, [index]);

  const goTo = useCallback(
    (next: number) => {
      if (images.length <= 1) return;
      const wrapped = (next + images.length) % images.length;
      setZoomed(false);
      setInternalIndex(wrapped);
      onIndexChange?.(wrapped);
    },
    [images.length, onIndexChange],
  );

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowLeft") {
        goTo(activeIndex - 1);
      } else if (e.key === "ArrowRight") {
        goTo(activeIndex + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, activeIndex, goTo, onClose]);

  if (!mounted || !isOpen) return null;

  const current = images[activeIndex];
  if (!current) return null;

  const hasMultiple = images.length > 1;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (zoomed || e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || zoomed || e.changedTouches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) {
        goTo(activeIndex + 1);
      } else {
        goTo(activeIndex - 1);
      }
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="查看大图"
      onClick={onClose}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="fixed inset-0 z-[100] flex flex-col bg-black/92 backdrop-blur-sm select-none"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      {/* Top bar */}
      <div
        className="flex shrink-0 items-center justify-between px-4 py-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="text-[13px] font-medium text-white/80 tabular-nums">
          {hasMultiple ? `${activeIndex + 1} / ${images.length}` : ""}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭大图"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Main image area */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto px-3 py-2">
        {hasMultiple && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goTo(activeIndex - 1);
            }}
            aria-label="上一张"
            className="absolute left-3 z-10 hidden h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/25 sm:flex"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <img
          src={current.url}
          alt={current.caption || ""}
          onClick={(e) => {
            e.stopPropagation();
            setZoomed((z) => !z);
          }}
          className={`max-h-full max-w-full rounded-lg object-contain transition-transform duration-200 ${
            zoomed ? "scale-150 cursor-zoom-out" : "cursor-zoom-in"
          }`}
        />

        {hasMultiple && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goTo(activeIndex + 1);
            }}
            aria-label="下一张"
            className="absolute right-3 z-10 hidden h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/25 sm:flex"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Caption bar */}
      {current.caption && (
        <div
          className="shrink-0 px-5 py-3 text-center text-[13px] text-white/85"
          onClick={(e) => e.stopPropagation()}
        >
          {current.caption}
        </div>
      )}
    </div>,
    document.body,
  );
}
