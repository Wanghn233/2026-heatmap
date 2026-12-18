"use client";

import { useMemo, useState } from "react";
import { MapPin } from "lucide-react";
import { BottomSheet } from "@/components/bottom-sheet";
import { ImageLightbox, type LightboxImage } from "@/components/image-lightbox";
import type { DemoDiary } from "@/lib/demo-data";

export function PublicDiaryFeed({ diaries }: { diaries: DemoDiary[] }) {
  const [selectedRoom, setSelectedRoom] = useState<string>("全部");
  const [activeDiary, setActiveDiary] = useState<DemoDiary | null>(null);
  const [lightbox, setLightbox] = useState<{
    images: LightboxImage[];
    index: number;
  } | null>(null);

  const rooms = useMemo(() => {
    const unique = Array.from(new Set(diaries.map((d) => d.roomName)));
    return ["全部", ...unique];
  }, [diaries]);

  const filtered = useMemo(
    () =>
      selectedRoom === "全部"
        ? diaries
        : diaries.filter((d) => d.roomName === selectedRoom),
    [diaries, selectedRoom],
  );

  return (
    <div className="space-y-4">
      {/* Horizontal single-line filter rail */}
      <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        {rooms.map((room) => {
          const active = selectedRoom === room;
          return (
            <button
              key={room}
              type="button"
              onClick={() => setSelectedRoom(room)}
              className={`h-9 shrink-0 rounded-lg border px-3.5 text-[13px] font-medium transition-colors duration-150 ${
                active
                  ? "border-accent bg-accent text-white"
                  : "border-hairline bg-surface text-muted hover:text-ink"
              }`}
            >
              {room}
            </button>
          );
        })}
      </div>

      {/* Editorial timeline list */}
      <div className="divide-y divide-hairline">
        {filtered.map((entry) => (
          <article
            key={entry.id}
            onClick={() => setActiveDiary(entry)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setActiveDiary(entry);
              }
            }}
            className="cursor-pointer py-5 transition-opacity duration-150 first:pt-2 hover:opacity-90 md:grid md:grid-cols-[136px_1fr] md:gap-6"
          >
            <div className="mb-1.5 text-[13px] text-muted tabular-nums md:mb-0 md:pt-1">
              <span className="font-medium text-ink md:block">
                {entry.entryDate}
              </span>
              <span className="ml-2 md:ml-0 md:mt-1 md:block">
                {entry.stageName} · {entry.roomName}
              </span>
            </div>

            <div className="space-y-3">
              <h3 className="text-[18px] font-semibold tracking-[-0.015em] text-ink">
                {entry.title}
              </h3>
              <p className="max-w-[65ch] text-[15px] text-muted">
                {entry.content}
              </p>
              {entry.locationName && (
                <p className="inline-flex items-center gap-1 text-[13px] text-muted">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
                  <span>{entry.locationName}</span>
                </p>
              )}

              {entry.images.length > 0 && (
                <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                  {entry.images.map((img, idx) => (
                    <figure
                      key={img.url}
                      className="overflow-hidden rounded-lg border border-hairline bg-subtle"
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setLightbox({
                            images: entry.images.map((i) => ({
                              url: i.url,
                              caption: i.caption || entry.title,
                            })),
                            index: idx,
                          });
                        }}
                        aria-label="查看大图"
                        className="block w-full cursor-zoom-in"
                      >
                        <img
                          src={img.url}
                          alt={img.caption}
                          className="aspect-[16/10] w-full object-cover"
                        />
                      </button>
                    </figure>
                  ))}
                </div>
              )}
            </div>
          </article>
        ))}
      </div>

      <BottomSheet
        open={Boolean(activeDiary)}
        onClose={() => setActiveDiary(null)}
        title={activeDiary?.title ?? ""}
      >
        {activeDiary && (
          <div className="space-y-4">
            <p className="text-[13px] text-muted tabular-nums">
              {activeDiary.entryDate} · {activeDiary.stageName} ·{" "}
              {activeDiary.roomName}
              {activeDiary.locationName ? ` · ${activeDiary.locationName}` : ""}
            </p>
            <p className="max-w-[65ch] whitespace-pre-line text-[15px] leading-relaxed text-ink">
              {activeDiary.content}
            </p>
            {activeDiary.images.map((img, idx) => (
              <figure key={img.url} className="space-y-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setLightbox({
                      images: activeDiary.images.map((i) => ({
                        url: i.url,
                        caption: i.caption || activeDiary.title,
                      })),
                      index: idx,
                    })
                  }
                  aria-label="查看大图"
                  className="block w-full cursor-zoom-in overflow-hidden rounded-lg border border-hairline"
                >
                  <img
                    src={img.url}
                    alt={img.caption}
                    className="w-full object-cover"
                  />
                </button>
                <figcaption className="text-[13px] text-muted">
                  {img.caption}
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </BottomSheet>

      <ImageLightbox
        images={lightbox?.images ?? []}
        index={lightbox?.index ?? null}
        onClose={() => setLightbox(null)}
        onIndexChange={(next) =>
          setLightbox((prev) => (prev ? { ...prev, index: next } : null))
        }
      />
    </div>
  );
}
