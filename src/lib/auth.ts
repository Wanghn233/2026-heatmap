import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";

export const SESSION_COOKIE_NAME = "renovation_session";
// 浏览器持久化 Cookie 上限（400 天，RFC 6265bis 最大值），JWT 本身不设过期时间
const PERSISTENT_COOKIE_MAX_AGE = 60 * 60 * 24 * 400;

export type AppUserId = "user1" | "user2";

export type SessionUser = {
  userId: AppUserId;
  displayName: string;
};

function getSessionSecret(): Uint8Array {
  const secret =
    process.env.SESSION_SECRET?.trim() ||
    process.env.APP_PASSWORD?.trim() ||
    process.env.USER1_PASSWORD?.trim();
  if (!secret) {
    throw new Error(
      "SESSION_SECRET, APP_PASSWORD, or USER1_PASSWORD must be configured.",
    );
  }
  return new TextEncoder().encode(secret);
}

/**
 * Timing-safe string comparison compatible with Edge and Node runtimes.
 */
export function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const aBytes = enc.encode(a);
  const bBytes = enc.encode(b);
  const len = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < len; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

export function getUserDisplayName(userId: AppUserId): string {
  if (userId === "user1") {
    return process.env.USER1_NAME?.trim() || "大宝贝";
  }
  return process.env.USER2_NAME?.trim() || "小宝贝";
}

export function hasAnyPasswordConfigured(): boolean {
  return Boolean(
    process.env.USER1_PASSWORD?.trim() ||
      process.env.USER2_PASSWORD?.trim() ||
      process.env.APP_PASSWORD?.trim(),
  );
}

/**
 * Resolves which of the two users owns the submitted password.
 * Supports distinct USER1_PASSWORD / USER2_PASSWORD, falling back to APP_PASSWORD as user1.
 */
export function resolveUserByPassword(input: string): SessionUser | null {
  const user1Pwd = process.env.USER1_PASSWORD?.trim();
  const user2Pwd = process.env.USER2_PASSWORD?.trim();
  const fallbackPwd = process.env.APP_PASSWORD?.trim();

  if (user1Pwd && safeEqual(input, user1Pwd)) {
    return { userId: "user1", displayName: getUserDisplayName("user1") };
  }
  if (user2Pwd && safeEqual(input, user2Pwd)) {
    return { userId: "user2", displayName: getUserDisplayName("user2") };
  }
  if (fallbackPwd && safeEqual(input, fallbackPwd)) {
    return { userId: "user1", displayName: getUserDisplayName("user1") };
  }
  return null;
}

/**
 * Used by automated external endpoints (/api/weight auto_push, /api/notify Cron)
 * where no userId is passed in the payload.
 */
export function verifyBearerToken(authHeader: string | null): boolean {
  const expected = process.env.APP_PASSWORD?.trim();
  if (!expected || !authHeader) return false;
  const [scheme, token] = authHeader.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) return false;
  return safeEqual(token, expected);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    role: "admin",
    userId: user.userId,
    displayName: user.displayName,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .sign(getSessionSecret());
}

export async function verifySessionPayload(
  token: string | undefined,
): Promise<SessionUser | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSessionSecret());
    if (payload.role !== "admin") return null;
    const userId: AppUserId = payload.userId === "user2" ? "user2" : "user1";
    const displayName =
      typeof payload.displayName === "string" && payload.displayName.trim()
        ? payload.displayName
        : getUserDisplayName(userId);
    return { userId, displayName };
  } catch {
    return null;
  }
}

export async function verifySessionToken(
  token: string | undefined,
): Promise<boolean> {
  return Boolean(await verifySessionPayload(token));
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionPayload(token);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  return Boolean(await getSessionUser());
}

export function getSessionCookieOptions() {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: PERSISTENT_COOKIE_MAX_AGE,
  };
}
