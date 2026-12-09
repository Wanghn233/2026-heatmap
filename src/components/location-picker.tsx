"use client";

import { useState } from "react";
import { Loader2, LocateFixed, MapPin, X } from "lucide-react";

export type GeoCoords = {
  lat: number;
  lng: number;
};

type PoiItem = {
  title: string;
  address: string;
  lat?: number | null;
  lng?: number | null;
};

export function LocationPicker({
  value,
  onChange,
  onCoordsChange,
  disabled = false,
  placeholder = "所在位置（选填）",
}: {
  value: string;
  onChange: (next: string) => void;
  onCoordsChange?: (coords: GeoCoords | null) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const [locating, setLocating] = useState(false);
  const [pois, setPois] = useState<PoiItem[]>([]);
  const [baseCoords, setBaseCoords] = useState<GeoCoords | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  const handleLocate = () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setHint("当前浏览器不支持定位，请手动输入");
      return;
    }

    setLocating(true);
    setHint(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(
            `/api/geo/reverse?lat=${encodeURIComponent(
              latitude,
            )}&lng=${encodeURIComponent(longitude)}`,
          );
          const data = await res.json().catch(() => ({}));

          if (!res.ok) {
            setHint(data.error || "获取位置失败，请手动输入");
            return;
          }

          const resolvedCoords: GeoCoords | null =
            typeof data.lat === "number" && typeof data.lng === "number"
              ? { lat: data.lat, lng: data.lng }
              : { lat: latitude, lng: longitude };
          setBaseCoords(resolvedCoords);
          onCoordsChange?.(resolvedCoords);

          if (!data.configured) {
            setHint("请手动输入位置名称");
            return;
          }

          const list: PoiItem[] = Array.isArray(data.pois) ? data.pois : [];
          setPois(list);

          if (data.recommended) {
            onChange(data.recommended);
          } else if (list[0]?.title) {
            onChange(list[0].title);
            if (typeof list[0].lat === "number" && typeof list[0].lng === "number") {
              onCoordsChange?.({ lat: list[0].lat, lng: list[0].lng });
            }
          } else {
            setHint("未识别到附近地点，请手动输入");
          }
        } catch {
          setHint("网络异常，请手动输入");
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setHint("未授予位置权限，请手动输入");
        } else {
          setHint("定位超时，请稍后重试或手动输入");
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      },
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="relative flex min-w-0 flex-1 items-center">
          <MapPin className="pointer-events-none absolute left-3 h-4 w-4 text-muted" />
          <input
            type="text"
            autoComplete="nope"
            data-form-type="other"
            disabled={disabled}
            value={value}
            onChange={(e) => {
              const next = e.target.value;
              onChange(next);
              if (!next.trim()) {
                onCoordsChange?.(null);
              }
            }}
            placeholder={placeholder}
            className="h-11 w-full min-w-0 rounded-lg border border-hairline bg-canvas pr-8 pl-9 text-[16px] text-ink outline-none focus:border-accent"
          />
          {value && !disabled && (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setPois([]);
                setBaseCoords(null);
                onCoordsChange?.(null);
              }}
              aria-label="清除位置"
              className="absolute right-2 flex h-7 w-7 items-center justify-center rounded-md text-muted hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={disabled || locating}
          onClick={handleLocate}
          className="inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-hairline bg-surface px-3 text-[13px] font-medium text-ink transition-colors duration-150 hover:border-accent disabled:opacity-50"
        >
          {locating ? (
            <Loader2 className="h-4 w-4 animate-spin text-accent" />
          ) : (
            <LocateFixed className="h-4 w-4 text-accent" />
          )}
          <span>{locating ? "定位中" : "定位"}</span>
        </button>
      </div>

      {hint && <p className="text-[13px] text-warn">{hint}</p>}

      {pois.length > 0 && (
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {pois.map((poi) => {
            const active = value === poi.title;
            return (
              <button
                key={`${poi.title}-${poi.address}`}
                type="button"
                onClick={() => {
                  onChange(poi.title);
                  if (typeof poi.lat === "number" && typeof poi.lng === "number") {
                    onCoordsChange?.({ lat: poi.lat, lng: poi.lng });
                  } else if (baseCoords) {
                    onCoordsChange?.(baseCoords);
                  }
                }}
                className={`h-8 shrink-0 rounded-md border px-2.5 text-[13px] transition-colors duration-150 ${
                  active
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-hairline bg-surface text-muted hover:text-ink"
                }`}
              >
                {poi.title}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
