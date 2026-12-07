import { asc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { ensureDefaultRooms } from "@/db/defaults";
import { rooms } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";

const createRoomSchema = z.object({
  name: z.string().trim().min(1, "请输入空间名称").max(40),
  areaSqm: z
    .union([z.number().positive().max(9999), z.string().trim(), z.null()])
    .optional(),
  sortOrder: z.number().int().optional(),
});

function parseAreaSqm(input: number | string | null | undefined): string | null {
  if (input === undefined || input === null || input === "") return null;
  const num = Number(input);
  if (!Number.isFinite(num) || num <= 0 || num > 9999) return null;
  return num.toFixed(2);
}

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

    return NextResponse.json({ rooms: list, dbReady: true });
  } catch (error) {
    console.error("Rooms GET error:", error);
    return NextResponse.json({ error: "读取空间列表失败" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const parsed = createRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const db = getDb();
    const [created] = await db
      .insert(rooms)
      .values({
        name: parsed.data.name,
        areaSqm: parseAreaSqm(parsed.data.areaSqm),
        sortOrder: parsed.data.sortOrder ?? 50,
      })
      .returning();

    return NextResponse.json({ room: created }, { status: 201 });
  } catch (error) {
    console.error("Rooms POST error:", error);
    return NextResponse.json({ error: "新增空间失败" }, { status: 500 });
  }
}
