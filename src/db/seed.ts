import { config } from "dotenv";
config({ path: ".env.local" });
config({ path: ".env" });
import { count } from "drizzle-orm";
import { getDb } from "./index";
import { rooms, stages } from "./schema";

async function seed() {
  const db = getDb();

  const [{ value: existingRooms }] = await db.select({ value: count() }).from(rooms);
  if (existingRooms === 0) {
    await db.insert(rooms).values([
      { name: "全屋", sortOrder: 1 },
      { name: "客厅", sortOrder: 2 },
      { name: "阳台", sortOrder: 3 },
      { name: "厨房", sortOrder: 4 },
      { name: "主卧", sortOrder: 5 },
      { name: "次卧", sortOrder: 6 },
      { name: "卫生间", sortOrder: 7 },
    ]);
    console.log("Seeded default rooms.");
  }

  const [{ value: existingStages }] = await db.select({ value: count() }).from(stages);
  if (existingStages === 0) {
    await db.insert(stages).values([
      { name: "前期设计与量房", track: "construction", status: "in_progress", progress: 40, sortOrder: 10 },
      { name: "主体拆改与砌墙", track: "construction", status: "pending", progress: 0, sortOrder: 20 },
      { name: "水电改造与验收", track: "construction", status: "pending", progress: 0, sortOrder: 30 },
      { name: "防水与泥瓦贴砖", track: "construction", status: "pending", progress: 0, sortOrder: 40 },
      { name: "木工吊顶", track: "construction", status: "pending", progress: 0, sortOrder: 50 },
      { name: "油漆与乳胶漆", track: "construction", status: "pending", progress: 0, sortOrder: 60 },
      { name: "主材与硬装安装", track: "construction", status: "pending", progress: 0, sortOrder: 70 },
      { name: "软装入场与开荒保洁", track: "construction", status: "pending", progress: 0, sortOrder: 80 },
      { name: "阳台封窗（测量/生产/安装）", track: "procurement", status: "pending", progress: 0, sortOrder: 110 },
      { name: "全屋定制（初尺/复尺/生产）", track: "procurement", status: "pending", progress: 0, sortOrder: 120 },
      { name: "木门与卫浴定制排期", track: "procurement", status: "pending", progress: 0, sortOrder: 130 },
    ]);
    console.log("Seeded default renovation stages.");
  }
}

seed()
  .then(() => {
    console.log("Seed complete.");
    process.exit(0);
  })
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
