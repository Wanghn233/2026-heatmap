import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  verifyBearerToken,
  verifySessionToken,
} from "@/lib/auth";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isStudioPage = pathname.startsWith("/studio");
  const isProtectedApi = pathname.startsWith("/api/upload");

  if (!isStudioPage && !isProtectedApi) {
    return NextResponse.next();
  }

  const cookieToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const hasValidSession = await verifySessionToken(cookieToken);

  if (hasValidSession) {
    return NextResponse.next();
  }

  if (isProtectedApi) {
    const hasBearer = verifyBearerToken(request.headers.get("authorization"));
    if (hasBearer) return NextResponse.next();
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/studio/:path*", "/api/upload/:path*"],
};
