import { and, asc, gte, lte } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, isDatabaseConfigured } from "@/db";
import { dailyTasks } from "@/db/schema";
import { isAdminAuthenticated, safeEqual, verifyBearerToken } from "@/lib/auth";

const TZ_OFFSET_MS = 8 * 60 * 60 * 1000;

const holidays: Record<string, string> = {
  "2026-01-01": "元旦",
  "2026-01-02": "元旦",
  "2026-01-03": "元旦",
  "2026-02-15": "春节",
  "2026-02-16": "春节",
  "2026-02-17": "春节",
  "2026-02-18": "春节",
  "2026-02-19": "春节",
  "2026-02-20": "春节",
  "2026-02-21": "春节",
  "2026-02-22": "春节",
  "2026-02-23": "春节",
  "2026-04-04": "清明节",
  "2026-04-05": "清明节",
  "2026-04-06": "清明节",
  "2026-05-01": "劳动节",
  "2026-05-02": "劳动节",
  "2026-05-03": "劳动节",
  "2026-05-04": "劳动节",
  "2026-05-05": "劳动节",
  "2026-06-19": "端午节",
  "2026-06-20": "端午节",
  "2026-06-21": "端午节",
  "2026-09-25": "中秋节",
  "2026-09-26": "中秋节",
  "2026-09-27": "中秋节",
  "2026-10-01": "国庆节",
  "2026-10-02": "国庆节",
  "2026-10-03": "国庆节",
  "2026-10-04": "国庆节",
  "2026-10-05": "国庆节",
  "2026-10-06": "国庆节",
  "2026-10-07": "国庆节",
};

const weekdayMap = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

const pad2 = (n: number) => String(n).padStart(2, "0");

const formatDateUTC = (date: Date) =>
  `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;

const addDaysToYmd = (ymd: string, days: number) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const ts = Date.UTC(y, m - 1, d) + days * 86400000;
  return formatDateUTC(new Date(ts));
};

const getNowCST = () => new Date(Date.now() + TZ_OFFSET_MS);

const getNowCSTString = () => {
  const now = getNowCST();
  return `${formatDateUTC(now)} ${pad2(now.getUTCHours())}:${pad2(now.getUTCMinutes())}:${pad2(
    now.getUTCSeconds(),
  )} (UTC+8)`;
};

type NotifyPayload = {
  now: string;
  today: {
    date: string;
    weekday: string;
    holiday?: string;
    tasks: { todo: string[]; done: string[]; giveup: string[] };
  };
  past7: { date: string; holiday?: string; todo: string[] }[];
  next3: { date: string; holiday?: string; todo: string[] }[];
};

const buildPrompt = (mode: "morning" | "evening", payload: NotifyPayload) => {
  const role =
    mode === "evening"
      ? "你是温柔而务实的晚间复盘助手。用中文给出简洁复盘与明日关注。"
      : "你是温柔而务实的早间计划助手。用中文给出简洁可执行的今日安排。";

  return {
    system:
      `${role}` +
      `输出要求：不超过8行，使用短句/要点；保留任务原文；不要发散，不要编造；` +
      `语气关怀但克制，不说空话；可给出1句鼓励或提醒；` +
      `任务名称必须使用「」包裹。\n\n` +
      `请根据模式输出：\n` +
      `- 早上：用自然语气串联当日、积压与未来3天；先提节假日影响，再说今日重点与积压提醒，最后加一句鼓励；提到的任务不要省略；任务名称用「」包裹。\n` +
      `- 晚上：用自然语气回顾今日完成/未完成，并给出迁移建议，最后加一句肯定；提到的任务不要省略；任务名称用「」包裹。\n` +
      `- 严格只输出当前模式的内容，不要同时输出早上与晚上的内容，不要出现“早上/晚上/复盘/计划”字样。`,
    user:
      `当前时间（UTC+8）：${payload.now}\n` +
      `今日：${payload.today.date} ${payload.today.weekday}${
        payload.today.holiday ? `（节假日：${payload.today.holiday}）` : ""
      }\n` +
      `模式：${mode === "evening" ? "晚间复盘" : "早间计划"}\n\n` +
      `前7天未完成（todo）任务：\n${payload.past7
        .map((d) => {
          const todoText = d.todo.length
            ? d.todo.map((t) => `「${t}」`).join("；")
            : "无";
          return `- ${d.date}${d.holiday ? `(${d.holiday})` : ""}: ${todoText}`;
        })
        .join("\n")}\n\n` +
      `今日全部任务：\n` +
      `- todo: ${
        payload.today.tasks.todo.length
          ? payload.today.tasks.todo.map((t) => `「${t}」`).join("；")
          : "无"
      }\n` +
      `- done: ${
        payload.today.tasks.done.length
          ? payload.today.tasks.done.map((t) => `「${t}」`).join("；")
          : "无"
      }\n` +
      `- giveup: ${
        payload.today.tasks.giveup.length
          ? payload.today.tasks.giveup.map((t) => `「${t}」`).join("；")
          : "无"
      }\n\n` +
      `后3天任务（todo）：\n${payload.next3
        .map((d) => {
          const todoText = d.todo.length
            ? d.todo.map((t) => `「${t}」`).join("；")
            : "无";
          return `- ${d.date}${d.holiday ? `(${d.holiday})` : ""}: ${todoText}`;
        })
        .join("\n")}\n`,
  };
};

const buildAiUrl = (base: string) => {
  const trimmed = base.replace(/\/+$/, "");
  return trimmed.endsWith("/v1")
    ? `${trimmed}/chat/completions`
    : `${trimmed}/v1/chat/completions`;
};

async function callAI(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  mode: "morning" | "evening";
  payload: NotifyPayload;
}) {
  const prompt = buildPrompt(params.mode, params.payload);
  const res = await fetch(buildAiUrl(params.baseUrl), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model: params.model,
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
      temperature: 0.4,
    }),
  });
  if (!res.ok) throw new Error(`AI request failed: ${res.status}`);
  const data = await res.json();
  return (data?.choices?.[0]?.message?.content?.trim() as string) || "";
}

async function isNotifyAuthorized(request: Request): Promise<boolean> {
  if (await isAdminAuthenticated()) return true;
  const authHeader = request.headers.get("authorization");
  if (verifyBearerToken(authHeader)) return true;

  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret && authHeader) {
    const [scheme, token] = authHeader.split(" ");
    if (scheme?.toLowerCase() === "bearer" && token && safeEqual(token, cronSecret)) {
      return true;
    }
  }
  return false;
}

async function handleNotify(request: Request) {
  if (!(await isNotifyAuthorized(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: "Database not configured" }, { status: 503 });
  }

  const webhookUrl = process.env.WEBHOOK_URL?.trim();
  const baseUrl = process.env.AI_BASE_URL?.trim();
  const apiKey = process.env.AI_API_KEY?.trim();
  const model = process.env.AI_MODEL?.trim();

  if (!webhookUrl || !baseUrl || !apiKey || !model) {
    return NextResponse.json(
      { error: "Missing required env vars" },
      { status: 500 },
    );
  }

  try {
    const nowCST = getNowCST();
    const today = formatDateUTC(nowCST);
    const hourCST = nowCST.getUTCHours();
    const normalizedMode: "morning" | "evening" =
      hourCST < 12 ? "morning" : "evening";

    const startRange = addDaysToYmd(today, -7);
    const endRange = addDaysToYmd(today, 3);

    const db = getDb();
    const rows = await db
      .select()
      .from(dailyTasks)
      .where(
        and(
          gte(dailyTasks.taskDate, startRange),
          lte(dailyTasks.taskDate, endRange),
        ),
      )
      .orderBy(asc(dailyTasks.taskDate), asc(dailyTasks.sortOrder));

    const byDate = new Map<
      string,
      { todo: string[]; done: string[]; giveup: string[] }
    >();
    for (const row of rows) {
      const bucket = byDate.get(row.taskDate) ?? {
        todo: [],
        done: [],
        giveup: [],
      };
      if (row.status === "done") bucket.done.push(row.text);
      else if (row.status === "giveup") bucket.giveup.push(row.text);
      else bucket.todo.push(row.text);
      byDate.set(row.taskDate, bucket);
    }

    const past7 = [];
    for (let i = 7; i >= 1; i -= 1) {
      const date = addDaysToYmd(today, -i);
      past7.push({
        date,
        holiday: holidays[date],
        todo: byDate.get(date)?.todo ?? [],
      });
    }

    const todayTasks = byDate.get(today) ?? { todo: [], done: [], giveup: [] };

    const next3 = [];
    for (let i = 1; i <= 3; i += 1) {
      const date = addDaysToYmd(today, i);
      next3.push({
        date,
        holiday: holidays[date],
        todo: byDate.get(date)?.todo ?? [],
      });
    }

    const payload: NotifyPayload = {
      now: getNowCSTString(),
      today: {
        date: today,
        weekday:
          weekdayMap[
            new Date(
              Date.UTC(
                Number(today.slice(0, 4)),
                Number(today.slice(5, 7)) - 1,
                Number(today.slice(8, 10)),
              ),
            ).getUTCDay()
          ],
        holiday: holidays[today],
        tasks: todayTasks,
      },
      past7,
      next3,
    };

    let aiContent = "";
    try {
      aiContent = await callAI({
        baseUrl,
        apiKey,
        model,
        mode: normalizedMode,
        payload,
      });
    } catch (err) {
      console.warn("AI call failed, fallback to local summary:", err);
    }

    const fallbackContent =
      `当前时间：${payload.now}\n` +
      `今日${payload.today.date} ${payload.today.weekday} ${
        payload.today.holiday ? `（节假日：${payload.today.holiday}）` : ""
      }\n` +
      `todo: ${
        payload.today.tasks.todo.length
          ? payload.today.tasks.todo.map((t) => `「${t}」`).join("；")
          : "无"
      }\n` +
      `done: ${
        payload.today.tasks.done.length
          ? payload.today.tasks.done.map((t) => `「${t}」`).join("；")
          : "无"
      }\n` +
      `giveup: ${
        payload.today.tasks.giveup.length
          ? payload.today.tasks.giveup.map((t) => `「${t}」`).join("；")
          : "无"
      }\n` +
      (normalizedMode === "evening"
        ? "今天辛苦了，哪怕只完成一点也值得肯定。"
        : "早安，今天我们从最重要的一件事开始。");

    const finalContent = aiContent || fallbackContent;

    const pushRes = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        msgtype: "text",
        text: { content: finalContent },
      }),
    });

    if (!pushRes.ok) {
      return NextResponse.json(
        { error: "Failed to send webhook" },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Notify Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}

export async function GET(request: Request) {
  return handleNotify(request);
}

export async function POST(request: Request) {
  return handleNotify(request);
}
