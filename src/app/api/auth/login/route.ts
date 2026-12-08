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

const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_FAILED_ATTEMPTS = 8;

type RateEntry = { count: number; resetAt: number };
const failedAttemptsByIp = new Map<string, RateEntry>();

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

function isRateLimited(ip: string, now: number): number | null {
  const entry = failedAttemptsByIp.get(ip);
  if (!entry) return null;
  if (now >= entry.resetAt) {
    failedAttemptsByIp.delete(ip);
    return null;
  }
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  }
  return null;
}

function recordFailure(ip: string, now: number) {
  const existing = failedAttemptsByIp.get(ip);
  if (!existing || now >= existing.resetAt) {
    failedAttemptsByIp.set(ip, {
      count: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
    });
  } else {
    existing.count += 1;
  }
  if (failedAttemptsByIp.size > 500) {
    for (const [key, val] of failedAttemptsByIp) {
      if (now >= val.resetAt) failedAttemptsByIp.delete(key);
    }
  }
}

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const now = Date.now();
  const retryAfterSec = isRateLimited(ip, now);
  if (retryAfterSec !== null) {
    return NextResponse.json(
      { error: `尝试次数过多，请 ${Math.ceil(retryAfterSec / 60)} 分钟后再试` },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfterSec) },
      },
    );
  }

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
      recordFailure(ip, now);
      return NextResponse.json({ error: "密码不正确" }, { status: 401 });
    }

    failedAttemptsByIp.delete(ip);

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
