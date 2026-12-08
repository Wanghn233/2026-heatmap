import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import { weightRecords, type WeightRecord } from "@/db/schema";
import { getSessionUser, verifyBearerToken } from "@/lib/auth";

const TZ_OFFSET_MS = 8 * 60 * 60 * 1000;

const pad2 = (n: number) => String(n).padStart(2, "0");

const getNowCST = () => new Date(Date.now() + TZ_OFFSET_MS);

const toCstParts = (date: Date) => ({
  date: `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`,
  time: `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())}`,
  hour: date.getUTCHours(),
});

const inferTimeSlot = (hour: number): "morning" | "evening" | "other" => {
  if (hour >= 4 && hour < 12) return "morning";
  if (hour >= 17 && hour < 24) return "evening";
  return "other";
};

const parsePositiveNumber = (value: unknown): number | null => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
};

const parseOptionalPositiveNumber = (value: unknown): number | null => {
  if (value === undefined || value === null || value === "") return null;
  return parsePositiveNumber(value);
};

const normalizeSource = (value: unknown) =>
  value === "manual_add" || value === "manual_edit" ? value : "auto_push";

const isValidDateValue = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

const isValidTimeValue = (value: unknown): value is string =>
  typeof value === "string" && /^\d{2}:\d{2}(:\d{2})?$/.test(value);

const buildMeasuredFields = ({
  measuredAt,
  measuredDate,
  measuredTime,
}: {
  measuredAt?: string;
  measuredDate?: string;
  measuredTime?: string;
}) => {
  if (measuredAt) {
    const date = new Date(measuredAt);
    if (Number.isFinite(date.getTime())) {
      const cstDate = new Date(date.getTime() + TZ_OFFSET_MS);
      const parts = toCstParts(cstDate);
      return {
        measuredAt: date,
        measuredDate: parts.date,
        measuredTime: parts.time,
        timeSlot: inferTimeSlot(parts.hour),
      };
    }
  }

  if (!isValidDateValue(measuredDate) || !isValidTimeValue(measuredTime)) {
    return null;
  }
  const normalizedTime =
    measuredTime.length === 5 ? `${measuredTime}:00` : measuredTime;
  const measuredAtMs = Date.parse(`${measuredDate}T${normalizedTime}+08:00`);
  if (!Number.isFinite(measuredAtMs)) return null;

  return {
    measuredAt: new Date(measuredAtMs),
    measuredDate,
    measuredTime: normalizedTime,
    timeSlot: inferTimeSlot(Number(normalizedTime.slice(0, 2))),
  };
};

// 保持与原 year/api/weight.js 完全一致的返回结构
const formatWeightResponse = (row: WeightRecord) => {
  const receivedAt = new Date(row.createdAt);
  const cstReceived = toCstParts(new Date(receivedAt.getTime() + TZ_OFFSET_MS));
  const measuredAt = new Date(row.measuredAt);

  return {
    id: String(row.id),
    userId: row.userId ?? null,
    source: row.source,
    weightKg: Number(row.weightKg),
    impedance: row.impedance == null ? null : Number(row.impedance),
    receivedAt: receivedAt.toISOString(),
    receivedAtMs: receivedAt.getTime(),
    receivedDate: cstReceived.date,
    receivedTime: cstReceived.time,
    measuredAt: measuredAt.toISOString(),
    measuredAtMs: measuredAt.getTime(),
    measuredDate: row.measuredDate,
    measuredTime: row.measuredTime,
    timeSlot: row.timeSlot,
  };
};

async function checkWeightAuth(request: Request) {
  const sessionUser = await getSessionUser();
  if (sessionUser) {
    return { ok: true as const, userId: sessionUser.userId };
  }
  if (verifyBearerToken(request.headers.get("authorization"))) {
    // 外部自动上报保持原逻辑：无 userId，由前端按区间（>= 65kg）或显式字段识别
    return { ok: true as const, userId: null };
  }
  return { ok: false as const, userId: null };
}

export async function GET(request: Request) {
  const auth = await checkWeightAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  const limit = Math.min(Math.max(Number(searchParams.get("limit")) || 50, 1), 500);

  const db = getDb();
  const rows = await db
    .select()
    .from(weightRecords)
    .orderBy(desc(weightRecords.measuredAt))
    .limit(limit);

  const records = rows.map(formatWeightResponse);
  return NextResponse.json({ records, count: records.length });
}

export async function POST(request: Request) {
  const auth = await checkWeightAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const weightKg = parsePositiveNumber(body?.weightKg ?? body?.weight);
    const impedance = parseOptionalPositiveNumber(body?.impedance);

    if (!weightKg) {
      return NextResponse.json(
        {
          error: "Invalid payload",
          expected: {
            weightKg: "positive number",
            impedance: "optional positive number",
          },
        },
        { status: 400 },
      );
    }

    const now = getNowCST();
    const parts = toCstParts(now);
    const measuredFields = buildMeasuredFields({
      measuredAt: body?.measuredAt || new Date().toISOString(),
      measuredDate: body?.measuredDate || parts.date,
      measuredTime: body?.measuredTime || parts.time,
    });

    if (!measuredFields) {
      return NextResponse.json({ error: "Invalid measured datetime" }, { status: 400 });
    }

    const source = normalizeSource(body?.source);
    const explicitUserId =
      body?.userId === "user1" || body?.userId === "user2"
        ? body.userId
        : auth.userId;

    const db = getDb();
    const [inserted] = await db
      .insert(weightRecords)
      .values({
        userId: explicitUserId,
        weightKg: String(weightKg),
        impedance: impedance == null ? null : String(impedance),
        measuredAt: measuredFields.measuredAt,
        measuredDate: measuredFields.measuredDate,
        measuredTime: measuredFields.measuredTime,
        timeSlot: measuredFields.timeSlot,
        source,
      })
      .returning();

    return NextResponse.json(
      { success: true, record: formatWeightResponse(inserted) },
      { status: 201 },
    );
  } catch (error) {
    console.error("Weight POST Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const auth = await checkWeightAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  try {
    const body = await request.json();
    const { searchParams } = new URL(request.url);
    const rawId = searchParams.get("id") || body?.id;
    const recordId = Number(rawId);
    if (!Number.isInteger(recordId) || recordId <= 0) {
      return NextResponse.json({ error: "Missing or invalid record id" }, { status: 400 });
    }

    const db = getDb();
    const [current] = await db
      .select()
      .from(weightRecords)
      .where(eq(weightRecords.id, recordId))
      .limit(1);

    if (!current) {
      return NextResponse.json({ error: "Record not found" }, { status: 404 });
    }

    const nextWeightKg =
      body?.weightKg === undefined
        ? Number(current.weightKg)
        : parsePositiveNumber(body.weightKg);
    const nextImpedance =
      body?.impedance === undefined
        ? current.impedance == null
          ? null
          : Number(current.impedance)
        : parseOptionalPositiveNumber(body.impedance);

    if (!nextWeightKg) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const measuredFields = buildMeasuredFields({
      measuredAt: body?.measuredAt,
      measuredDate: body?.measuredDate ?? current.measuredDate,
      measuredTime: body?.measuredTime ?? current.measuredTime,
    });
    if (!measuredFields) {
      return NextResponse.json({ error: "Invalid measured datetime" }, { status: 400 });
    }

    const [updated] = await db
      .update(weightRecords)
      .set({
        weightKg: String(nextWeightKg),
        impedance: nextImpedance == null ? null : String(nextImpedance),
        source: "manual_edit",
        measuredAt: measuredFields.measuredAt,
        measuredDate: measuredFields.measuredDate,
        measuredTime: measuredFields.measuredTime,
        timeSlot: measuredFields.timeSlot,
      })
      .where(eq(weightRecords.id, recordId))
      .returning();

    return NextResponse.json({
      success: true,
      record: formatWeightResponse(updated),
    });
  } catch (error) {
    console.error("Weight PATCH Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await checkWeightAuth(request);
  if (!auth.ok) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const { searchParams } = new URL(request.url);
  let rawId: unknown = searchParams.get("id");
  if (!rawId) {
    try {
      const body = await request.json();
      rawId = body?.id;
    } catch {
      // ignore empty body
    }
  }
  const recordId = Number(rawId);
  if (!Number.isInteger(recordId) || recordId <= 0) {
    return NextResponse.json({ error: "Missing or invalid record id" }, { status: 400 });
  }

  const db = getDb();
  const deleted = await db
    .delete(weightRecords)
    .where(eq(weightRecords.id, recordId))
    .returning({ id: weightRecords.id });

  if (deleted.length === 0) {
    return NextResponse.json({ error: "Record not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, id: String(recordId) });
}
