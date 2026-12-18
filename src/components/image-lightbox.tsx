"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

export type LightboxImage = {
  url: string;
  caption?: string | null;
};

function touchDistance(t1: React.Touch, t2: React.Touch): number {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}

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
  const [mounted, setMounted] = useState(false);

  // Horizontal carousel drag state
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  // Pinch / wheel zoom + pan state (rendered via CSS transform, never scrollbars)
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });

  const gestureRef = useRef<{
    mode: "none" | "swipe" | "pan" | "pinch";
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    startDist: number;
    startScale: number;
    startTime: number;
    moved: boolean;
  }>({
    mode: "none",
    startX: 0,
    startY: 0,
    startPanX: 0,
    startPanY: 0,
    startDist: 0,
    startScale: 1,
    startTime: 0,
    moved: false,
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  const isOpen = index !== null && images.length > 0;
  const activeIndex = Math.min(
    Math.max(index ?? internalIndex, 0),
    Math.max(images.length - 1, 0),
  );

  const resetZoom = useCallback(() => {
    setScale(1);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    if (index !== null) {
      setInternalIndex(index);
      setDragX(0);
      setIsDragging(false);
      resetZoom();
    }
  }, [index, resetZoom]);

  const goTo = useCallback(
    (next: number, wrap = false) => {
      if (images.length <= 1) return;
      const target = wrap
        ? (next + images.length) % images.length
        : Math.min(Math.max(next, 0), images.length - 1);
      resetZoom();
      setDragX(0);
      setIsDragging(false);
      setInternalIndex(target);
      onIndexChange?.(target);
    },
    [images.length, onIndexChange, resetZoom],
  );

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowLeft") {
        goTo(activeIndex - 1, true);
      } else if (e.key === "ArrowRight") {
        goTo(activeIndex + 1, true);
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
    if (e.touches.length === 2) {
      gestureRef.current = {
        mode: "pinch",
        startX: 0,
        startY: 0,
        startPanX: pan.x,
        startPanY: pan.y,
        startDist: touchDistance(e.touches[0], e.touches[1]),
        startScale: scale,
        startTime: Date.now(),
        moved: true,
      };
      setIsDragging(false);
      setDragX(0);
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      gestureRef.current = {
        mode: scale > 1.02 ? "pan" : "swipe",
        startX: t.clientX,
        startY: t.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
        startDist: 0,
        startScale: scale,
        startTime: Date.now(),
        moved: false,
      };
      if (scale <= 1.02) {
        setIsDragging(true);
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const g = gestureRef.current;

    if (e.touches.length === 2 && g.mode === "pinch" && g.startDist > 0) {
      const dist = touchDistance(e.touches[0], e.touches[1]);
      const nextScale = Math.min(Math.max(g.startScale * (dist / g.startDist), 1), 3.5);
      setScale(nextScale);
      if (nextScale <= 1.02) {
        setPan({ x: 0, y: 0 });
      }
      g.moved = true;
      return;
    }

    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - g.startX;
    const dy = t.clientY - g.startY;

    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      g.moved = true;
    }

    if (g.mode === "pan") {
      setPan({ x: g.startPanX + dx, y: g.startPanY + dy });
      return;
    }

    if (g.mode === "swipe" && hasMultiple) {
      const atStart = activeIndex === 0 && dx > 0;
      const atEnd = activeIndex === images.length - 1 && dx < 0;
      setDragX(atStart || atEnd ? dx * 0.3 : dx);
    }
  };

  const handleTouchEnd = () => {
    const g = gestureRef.current;
    if (g.mode === "pinch") {
      if (scale < 1.05) {
        resetZoom();
      }
      g.mode = "none";
      return;
    }

    if (g.mode === "swipe") {
      setIsDragging(false);
      const elapsed = Math.max(Date.now() - g.startTime, 1);
      const velocity = Math.abs(dragX) / elapsed;
      const threshold = velocity > 0.35 ? 30 : 60;

      if (hasMultiple && dragX < -threshold && activeIndex < images.length - 1) {
        goTo(activeIndex + 1, false);
      } else if (hasMultiple && dragX > threshold && activeIndex > 0) {
        goTo(activeIndex - 1, false);
      } else {
        setDragX(0);
      }
    }

    g.mode = "none";
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = -e.deltaY * 0.004;
    setScale((prev) => {
      const next = Math.min(Math.max(prev + delta, 1), 3.5);
      if (next <= 1.02) {
        setPan({ x: 0, y: 0 });
        return 1;
      }
      return next;
    });
  };

  const handleStageClick = () => {
    if (gestureRef.current.moved) {
      gestureRef.current.moved = false;
      return;
    }
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="查看大图"
      onClick={handleStageClick}
      onWheel={handleWheel}
      className="no-scrollbar fixed inset-0 z-[100] flex flex-col overflow-hidden bg-black/92 backdrop-blur-sm select-none"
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

      {/* Sliding viewport — overflow-hidden + no-scrollbar ensures zero scrollbars even when zoomed */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="no-scrollbar relative min-h-0 flex-1 overflow-hidden touch-none"
      >
        {hasMultiple && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goTo(activeIndex - 1, true);
            }}
            aria-label="上一张"
            className="absolute top-1/2 left-3 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/25 sm:flex"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        <div
          className="flex h-full w-full will-change-transform"
          style={{
            transform: `translate3d(calc(-${activeIndex * 100}% + ${dragX}px), 0, 0)`,
            transition: isDragging
              ? "none"
              : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          {images.map((img, i) => {
            const isCurrent = i === activeIndex;
            return (
              <div
                key={`${img.url}-${i}`}
                className="flex h-full w-full shrink-0 items-center justify-center px-3 py-2"
              >
                <img
                  src={img.url}
                  alt={img.caption || ""}
                  draggable={false}
                  style={
                    isCurrent
                      ? {
                          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`,
                          transition:
                            gestureRef.current.mode === "pinch" ||
                            gestureRef.current.mode === "pan"
                              ? "none"
                              : "transform 180ms ease-out",
                        }
                      : undefined
                  }
                  className="max-h-full max-w-full cursor-zoom-out rounded-lg object-contain will-change-transform"
                />
              </div>
            );
          })}
        </div>

        {hasMultiple && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goTo(activeIndex + 1, true);
            }}
            aria-label="下一张"
            className="absolute top-1/2 right-3 z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/25 sm:flex"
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
