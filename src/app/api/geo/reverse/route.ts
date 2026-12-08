import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { wgs84ToGcj02 } from "@/lib/geo";

type PoiCandidate = {
  title: string;
  address: string;
  lat: number | null;
  lng: number | null;
};

async function reverseWithTencent(
  lat: number,
  lng: number,
  key: string,
  sk?: string,
  referer?: string,
): Promise<{ recommended: string; pois: PoiCandidate[] }> {
  const path = "/ws/geocoder/v1";
  const params: [string, string][] = [
    ["get_poi", "1"],
    ["key", key],
    ["location", `${lat},${lng}`],
    ["poi_options", "radius=500;page_size=8"],
  ];

  // Parameters are already sorted alphabetically by key
  const rawQuery = params.map(([k, v]) => `${k}=${v}`).join("&");
  const encodedQuery = params
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");

  let url = `https://apis.map.qq.com${path}?${encodedQuery}`;
  if (sk) {
    const sig = createHash("md5")
      .update(`${path}?${rawQuery}${sk}`)
      .digest("hex");
    url += `&sig=${sig}`;
  }

  const headers: Record<string, string> = {};
  if (referer) {
    headers.Referer = referer;
  }

  const res = await fetch(url, { cache: "no-store", headers });
  if (!res.ok) {
    throw new Error(`Tencent geocoder HTTP ${res.status}`);
  }
  const data = await res.json();
  if (data.status !== 0) {
    throw new Error(data.message || "逆地址解析失败");
  }

  const result = data.result ?? {};
  const recommended: string =
    result.formatted_addresses?.recommend ||
    result.formatted_addresses?.rough ||
    result.address ||
    "";

  const rawPois: Array<{
    title?: string;
    address?: string;
    location?: { lat?: number; lng?: number };
  }> = Array.isArray(result.pois) ? result.pois : [];

  const pois: PoiCandidate[] = rawPois
    .filter((p) => typeof p.title === "string" && p.title.trim())
    .slice(0, 8)
    .map((p) => ({
      title: p.title!.trim(),
      address: typeof p.address === "string" ? p.address.trim() : "",
      lat:
        typeof p.location?.lat === "number" && Number.isFinite(p.location.lat)
          ? p.location.lat
          : null,
      lng:
        typeof p.location?.lng === "number" && Number.isFinite(p.location.lng)
          ? p.location.lng
          : null,
    }));

  return { recommended, pois };
}

async function reverseWithAmap(
  lat: number,
  lng: number,
  key: string,
): Promise<{ recommended: string; pois: PoiCandidate[] }> {
  const url = `https://restapi.amap.com/v3/geocode/regeo?location=${lng},${lat}&key=${encodeURIComponent(
    key,
  )}&radius=500&extensions=all`;

  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`AMap regeo HTTP ${res.status}`);
  }
  const data = await res.json();
  if (data.status !== "1") {
    throw new Error(data.info || "逆地址解析失败");
  }

  const regeo = data.regeocode ?? {};
  const aoiName =
    Array.isArray(regeo.aois) && regeo.aois[0]?.name ? regeo.aois[0].name : "";
  const recommended: string = aoiName || regeo.formatted_address || "";

  const rawPois: Array<{ name?: string; address?: string; location?: string }> =
    Array.isArray(regeo.pois) ? regeo.pois : [];

  const pois: PoiCandidate[] = rawPois
    .filter((p) => typeof p.name === "string" && p.name.trim())
    .slice(0, 8)
    .map((p) => {
      let poiLat: number | null = null;
      let poiLng: number | null = null;
      if (typeof p.location === "string" && p.location.includes(",")) {
        const [lngStr, latStr] = p.location.split(",");
        const parsedLng = Number(lngStr);
        const parsedLat = Number(latStr);
        if (Number.isFinite(parsedLat) && Number.isFinite(parsedLng)) {
          poiLat = parsedLat;
          poiLng = parsedLng;
        }
      }
      return {
        title: p.name!.trim(),
        address: typeof p.address === "string" ? p.address.trim() : "",
        lat: poiLat,
        lng: poiLng,
      };
    });

  return { recommended, pois };
}

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const parsedUrl = new URL(request.url);
  const rawLat = Number(parsedUrl.searchParams.get("lat"));
  const rawLng = Number(parsedUrl.searchParams.get("lng"));

  if (
    !Number.isFinite(rawLat) ||
    !Number.isFinite(rawLng) ||
    Math.abs(rawLat) > 90 ||
    Math.abs(rawLng) > 180
  ) {
    return NextResponse.json({ error: "经纬度参数无效" }, { status: 400 });
  }

  const tencentKey = process.env.TENCENT_MAP_KEY?.trim();
  const tencentSk = process.env.TENCENT_MAP_SK?.trim();
  const amapKey = process.env.AMAP_KEY?.trim();

  const gcj = wgs84ToGcj02(rawLat, rawLng);

  if (!tencentKey && !amapKey) {
    return NextResponse.json({
      configured: false,
      lat: gcj.lat,
      lng: gcj.lng,
      recommended: "",
      pois: [],
      message: "尚未配置定位服务密钥，请手动输入地址",
    });
  }

  const referer =
    request.headers.get("referer") ||
    request.headers.get("origin") ||
    `${parsedUrl.origin}/`;

  try {
    const result = tencentKey
      ? await reverseWithTencent(
          gcj.lat,
          gcj.lng,
          tencentKey,
          tencentSk,
          referer,
        )
      : await reverseWithAmap(gcj.lat, gcj.lng, amapKey!);

    return NextResponse.json({
      configured: true,
      lat: gcj.lat,
      lng: gcj.lng,
      recommended: result.recommended,
      pois: result.pois,
    });
  } catch (error) {
    console.error("Geo reverse error:", error);
    return NextResponse.json(
      { error: "获取位置名称失败，请手动输入" },
      { status: 502 },
    );
  }
}
