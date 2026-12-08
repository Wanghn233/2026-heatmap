import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { wgs84ToGcj02 } from "@/lib/geo";

type PoiCandidate = {
  title: string;
  address: string;
};

async function reverseWithTencent(
  lat: number,
  lng: number,
  key: string,
): Promise<{ recommended: string; pois: PoiCandidate[] }> {
  const url = `https://apis.map.qq.com/ws/geocoder/v1/?location=${lat},${lng}&key=${encodeURIComponent(
    key,
  )}&get_poi=1&poi_options=radius=500;page_size=8`;

  const res = await fetch(url, { cache: "no-store" });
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

  const rawPois: Array<{ title?: string; address?: string }> = Array.isArray(
    result.pois,
  )
    ? result.pois
    : [];

  const pois: PoiCandidate[] = rawPois
    .filter((p) => typeof p.title === "string" && p.title.trim())
    .slice(0, 8)
    .map((p) => ({
      title: p.title!.trim(),
      address: typeof p.address === "string" ? p.address.trim() : "",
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

  const rawPois: Array<{ name?: string; address?: string }> = Array.isArray(
    regeo.pois,
  )
    ? regeo.pois
    : [];

  const pois: PoiCandidate[] = rawPois
    .filter((p) => typeof p.name === "string" && p.name.trim())
    .slice(0, 8)
    .map((p) => ({
      title: p.name!.trim(),
      address: typeof p.address === "string" ? p.address.trim() : "",
    }));

  return { recommended, pois };
}

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const rawLat = Number(searchParams.get("lat"));
  const rawLng = Number(searchParams.get("lng"));

  if (
    !Number.isFinite(rawLat) ||
    !Number.isFinite(rawLng) ||
    Math.abs(rawLat) > 90 ||
    Math.abs(rawLng) > 180
  ) {
    return NextResponse.json({ error: "经纬度参数无效" }, { status: 400 });
  }

  const tencentKey = process.env.TENCENT_MAP_KEY?.trim();
  const amapKey = process.env.AMAP_KEY?.trim();

  if (!tencentKey && !amapKey) {
    return NextResponse.json({
      configured: false,
      recommended: "",
      pois: [],
      message: "尚未配置定位服务密钥，请手动输入地址",
    });
  }

  const gcj = wgs84ToGcj02(rawLat, rawLng);

  try {
    const result = tencentKey
      ? await reverseWithTencent(gcj.lat, gcj.lng, tencentKey)
      : await reverseWithAmap(gcj.lat, gcj.lng, amapKey!);

    return NextResponse.json({
      configured: true,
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
