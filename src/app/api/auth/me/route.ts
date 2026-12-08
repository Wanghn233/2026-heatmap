import { NextResponse } from "next/server";
import { getSessionUser, getUserDisplayName } from "@/lib/auth";

export async function GET() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const user1Name = getUserDisplayName("user1");
  const user2Name = getUserDisplayName("user2");

  return NextResponse.json({
    currentUserId: sessionUser.userId,
    displayName: sessionUser.displayName,
    user1Name,
    user2Name,
  });
}
