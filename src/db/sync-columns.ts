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
  `CREATE TABLE IF NOT EXISTS item_reactions (
    id serial PRIMARY KEY,
    target_type text NOT NULL,
    target_id integer NOT NULL,
    user_id text NOT NULL,
    emoji text NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS item_reactions_unique_idx ON item_reactions (target_type, target_id, user_id, emoji)`,
  `CREATE INDEX IF NOT EXISTS item_reactions_target_idx ON item_reactions (target_type, target_id)`,
  `CREATE TABLE IF NOT EXISTS item_comments (
    id serial PRIMARY KEY,
    target_type text NOT NULL,
    target_id integer NOT NULL,
    user_id text NOT NULL,
    content text NOT NULL,
    is_boost boolean NOT NULL DEFAULT false,
    created_at timestamp with time zone NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS item_comments_target_idx ON item_comments (target_type, target_id, created_at)`,
  `ALTER TABLE expenses ADD COLUMN IF NOT EXISTS payments jsonb NOT NULL DEFAULT '[]'::jsonb`,
  `ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS expense_id integer`,
  `CREATE INDEX IF NOT EXISTS media_assets_expense_idx ON media_assets (expense_id)`,
  `CREATE TABLE IF NOT EXISTS pet_state (
    id integer PRIMARY KEY DEFAULT 1,
    name text NOT NULL DEFAULT '风铃花宝',
    exp integer NOT NULL DEFAULT 0,
    hunger integer NOT NULL DEFAULT 80,
    mood integer NOT NULL DEFAULT 80,
    cleanliness integer NOT NULL DEFAULT 85,
    dew integer NOT NULL DEFAULT 30,
    low_days integer NOT NULL DEFAULT 0,
    is_sick boolean NOT NULL DEFAULT false,
    last_settled_date date,
    last_interaction_at timestamp with time zone NOT NULL DEFAULT now(),
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    updated_at timestamp with time zone NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS pet_logs (
    id serial PRIMARY KEY,
    user_id text NOT NULL,
    action text NOT NULL,
    summary text NOT NULL,
    exp_delta integer NOT NULL DEFAULT 0,
    dew_delta integer NOT NULL DEFAULT 0,
    log_date date NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS pet_logs_date_idx ON pet_logs (log_date, created_at)`,
  `CREATE INDEX IF NOT EXISTS pet_logs_created_idx ON pet_logs (created_at)`,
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
