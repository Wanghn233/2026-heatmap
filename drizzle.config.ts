import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// 优先加载 Next.js 本地常用的 .env.local，其次回退 .env
config({ path: ".env.local" });
config({ path: ".env" });

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "",
  },
});
