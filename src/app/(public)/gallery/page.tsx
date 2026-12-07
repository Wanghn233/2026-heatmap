import { DEMO_GALLERY } from "@/lib/demo-data";

export default function PublicGalleryPage() {
  return (
    <div className="space-y-5">
      <div className="border-b border-hairline pb-3">
        <h1 className="text-[22px] font-semibold tracking-[-0.025em] text-ink md:text-[26px]">
          公开施工图库
        </h1>
        <p className="mt-1 text-[13px] text-muted tabular-nums">
          共 {DEMO_GALLERY.length} 张公开现场与蓝图记录 · 本地演示数据
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {DEMO_GALLERY.map((item) => (
          <figure
            key={item.id}
            className="overflow-hidden rounded-xl border border-hairline bg-surface"
          >
            <img
              src={item.url}
              alt={item.caption}
              className="aspect-[16/10] w-full border-b border-hairline bg-subtle object-cover"
            />
            <figcaption className="p-3.5">
              <p className="text-[15px] font-medium text-ink">{item.caption}</p>
              <p className="mt-1 text-[13px] text-muted tabular-nums">
                {item.date} · {item.stageName} · {item.roomName}
              </p>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
