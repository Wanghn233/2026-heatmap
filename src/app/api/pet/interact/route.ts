import { NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseConfigured } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { applyPetAction } from "@/lib/pet";

const interactSchema = z.object({
  action: z.enum(["pat", "clean", "feed_dew", "cure_lotus"]),
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const parsed = interactSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "不支持的互动类型" }, { status: 400 });
    }

    const result = await applyPetAction({
      userId: user.userId,
      action: parsed.data.action,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("Pet interact POST error:", error);
    return NextResponse.json({ error: "互动失败，请稍后再试" }, { status: 500 });
  }
}
