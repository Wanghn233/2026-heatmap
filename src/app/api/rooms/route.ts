import { asc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import { ensureDefaultRooms } from "@/db/defaults";
import { rooms } from "@/db/schema";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ rooms: [], dbReady: false });
  }

  try {
    const db = getDb();
    let list = await db
      .select()
      .from(rooms)
      .orderBy(asc(rooms.sortOrder), asc(rooms.id));

    if (list.length === 0) {
      await ensureDefaultRooms();
      list = await db
        .select()
        .from(rooms)
        .orderBy(asc(rooms.sortOrder), asc(rooms.id));
    }

    return NextResponse.json(
      { rooms: list, dbReady: true },
      {
        headers: {
          "Cache-Control": "private, max-age=300, stale-while-revalidate=3600",
        },
      },
    );
  } catch (error) {
    console.error("Rooms GET error:", error);
    return NextResponse.json({ error: "读取空间列表失败" }, { status: 500 });
  }
}
