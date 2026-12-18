"use client";

import { useState } from "react";
import { ImageLightbox } from "@/components/image-lightbox";

export type GalleryItem = {
  id: number | string;
  url: string;
  caption: string;
  stageName: string;
  roomName: string;
  date: string;
};

export function PublicGalleryGrid({ items }: { items: GalleryItem[] }) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {items.map((item, idx) => (
          <figure
            key={item.id}
            className="overflow-hidden rounded-xl border border-hairline bg-surface"
          >
            <button
              type="button"
              onClick={() => setLightboxIndex(idx)}
              className="block w-full cursor-zoom-in overflow-hidden border-b border-hairline bg-subtle"
              aria-label={`查看大图：${item.caption}`}
            >
              <img
                src={item.url}
                alt={item.caption}
                className="aspect-[16/10] w-full object-cover transition-transform duration-200 hover:scale-[1.02]"
              />
            </button>
            <figcaption className="p-3.5">
              <p className="text-[15px] font-medium text-ink">{item.caption}</p>
              <p className="mt-1 text-[13px] text-muted tabular-nums">
                {item.date} · {item.stageName} · {item.roomName}
              </p>
            </figcaption>
          </figure>
        ))}
      </div>

      <ImageLightbox
        images={items.map((item) => ({
          url: item.url,
          caption: `${item.caption} · ${item.date} · ${item.stageName}`,
        }))}
        index={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onIndexChange={setLightboxIndex}
      />
    </>
  );
}
