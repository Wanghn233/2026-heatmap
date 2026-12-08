import { config } from "dotenv";
config({ path: ".env.local" });
config({ path: ".env" });
import { sql } from "drizzle-orm";
import { getDb } from "./index";

const STATEMENTS = [
  `ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS meal_id integer`,
  `CREATE INDEX IF NOT EXISTS media_assets_meal_idx ON media_assets (meal_id)`,
  `ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS author_id text`,
  `ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS location_name text`,
  `ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS location_lat double precision`,
  `ALTER TABLE diary_entries ADD COLUMN IF NOT EXISTS location_lng double precision`,
  `ALTER TABLE memos ADD COLUMN IF NOT EXISTS author_id text`,
  `ALTER TABLE memos ADD COLUMN IF NOT EXISTS location_name text`,
  `ALTER TABLE memos ADD COLUMN IF NOT EXISTS location_lat double precision`,
  `ALTER TABLE memos ADD COLUMN IF NOT EXISTS location_lng double precision`,
  `ALTER TABLE meals ADD COLUMN IF NOT EXISTS location_name text`,
  `ALTER TABLE meals ADD COLUMN IF NOT EXISTS location_lat double precision`,
  `ALTER TABLE meals ADD COLUMN IF NOT EXISTS location_lng double precision`,
  `ALTER TABLE weight_records ADD COLUMN IF NOT EXISTS user_id text`,
];

async function main() {
  const db = getDb();

  for (const stmt of STATEMENTS) {
    await db.execute(sql.raw(stmt));
    console.log("OK:", stmt);
  }

  console.log("Schema columns synced successfully.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Schema sync failed:", err);
    process.exit(1);
  });
