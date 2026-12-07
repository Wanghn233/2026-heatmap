import { count } from "drizzle-orm";
import { getDb } from "@/db";
import { rooms, stages } from "@/db/schema";

const DEFAULT_ROOMS = [
  { name: "全屋", sortOrder: 1 },
  { name: "客厅", sortOrder: 2 },
  { name: "阳台", sortOrder: 3 },
  { name: "厨房", sortOrder: 4 },
  { name: "主卧", sortOrder: 5 },
  { name: "次卧", sortOrder: 6 },
  { name: "卫生间", sortOrder: 7 },
];

const DEFAULT_STAGES = [
  { name: "量房与平面定稿", track: "construction", status: "in_progress", progress: 40, sortOrder: 10 },
  { name: "主体拆改与砌墙", track: "construction", status: "pending", progress: 0, sortOrder: 20 },
  { name: "水电改造与验收", track: "construction", status: "pending", progress: 0, sortOrder: 30 },
  { name: "防水与泥瓦贴砖", track: "construction", status: "pending", progress: 0, sortOrder: 40 },
  { name: "木工吊顶与基层", track: "construction", status: "pending", progress: 0, sortOrder: 50 },
  { name: "油漆与乳胶漆", track: "construction", status: "pending", progress: 0, sortOrder: 60 },
  { name: "主材与硬装安装", track: "construction", status: "pending", progress: 0, sortOrder: 70 },
  { name: "软装入场与开荒保洁", track: "construction", status: "pending", progress: 0, sortOrder: 80 },
  { name: "阳台封窗（测量/生产/安装）", track: "procurement", status: "pending", progress: 0, sortOrder: 110 },
  { name: "全屋定制（初尺/复尺/生产）", track: "procurement", status: "pending", progress: 0, sortOrder: 120 },
  { name: "木门与卫浴定制排期", track: "procurement", status: "pending", progress: 0, sortOrder: 130 },
];

export async function ensureDefaultRooms() {
  const db = getDb();
  const [{ value }] = await db.select({ value: count() }).from(rooms);
  if (value === 0) {
    await db.insert(rooms).values(DEFAULT_ROOMS);
  }
}

export async function ensureDefaultStages() {
  const db = getDb();
  const [{ value }] = await db.select({ value: count() }).from(stages);
  if (value === 0) {
    await db.insert(stages).values(DEFAULT_STAGES);
  }
}
