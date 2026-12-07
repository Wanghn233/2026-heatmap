import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@/db";
import { rooms } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";

const updateRoomSchema = z.object({
  name: z.string().trim().min(1, "请输入空间名称").max(40).optional(),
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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  const { id } = await context.params;
  const roomId = Number(id);
  if (!Number.isInteger(roomId) || roomId <= 0) {
    return NextResponse.json({ error: "无效的空间 ID" }, { status: 400 });
  }

  try {
    const body = await request.json();
    const parsed = updateRoomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "参数无效" },
        { status: 400 },
      );
    }

    const updates: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.areaSqm !== undefined) {
      updates.areaSqm = parseAreaSqm(parsed.data.areaSqm);
    }
    if (parsed.data.sortOrder !== undefined) {
      updates.sortOrder = parsed.data.sortOrder;
    }

    const db = getDb();
    const [updated] = await db
      .update(rooms)
      .set(updates)
      .where(eq(rooms.id, roomId))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "空间不存在" }, { status: 404 });
    }

    return NextResponse.json({ room: updated });
  } catch (error) {
    console.error("Rooms PATCH error:", error);
    return NextResponse.json({ error: "更新空间失败" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "服务尚未初始化完成" }, { status: 503 });
  }

  const { id } = await context.params;
  const roomId = Number(id);
  if (!Number.isInteger(roomId) || roomId <= 0) {
    return NextResponse.json({ error: "无效的空间 ID" }, { status: 400 });
  }

  try {
    const db = getDb();
    const deleted = await db
      .delete(rooms)
      .where(eq(rooms.id, roomId))
      .returning({ id: rooms.id });

    if (deleted.length === 0) {
      return NextResponse.json({ error: "空间不存在" }, { status: 404 });
    }

    return NextResponse.json({ success: true, id: roomId });
  } catch (error) {
    console.error("Rooms DELETE error:", error);
    return NextResponse.json({ error: "删除空间失败" }, { status: 500 });
  }
}
