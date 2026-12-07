import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createSessionToken,
  getSessionCookieOptions,
  hasAnyPasswordConfigured,
  resolveUserByPassword,
} from "@/lib/auth";

const loginSchema = z.object({
  password: z.string().min(1, "请输入访问密码"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    if (!hasAnyPasswordConfigured()) {
      return NextResponse.json(
        { error: "服务端尚未配置 USER1_PASSWORD / APP_PASSWORD 环境变量" },
        { status: 500 },
      );
    }

    const user = resolveUserByPassword(parsed.data.password);
    if (!user) {
      return NextResponse.json({ error: "密码不正确" }, { status: 401 });
    }

    const token = await createSessionToken(user);
    const response = NextResponse.json({ success: true, user });
    response.cookies.set({
      ...getSessionCookieOptions(),
      value: token,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "登录请求解析失败" }, { status: 400 });
  }
}
