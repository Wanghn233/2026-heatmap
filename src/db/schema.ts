import {
  AnyPgColumn,
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// ---------------------------------------------------------------------------
// 1. 装修阶段与甘特图工序表（支持两级父子工序、双轨道、计划/实际双时间轴）
// ---------------------------------------------------------------------------
export const stages = pgTable(
  "stages",
  {
    id: serial("id").primaryKey(),
    parentId: integer("parent_id").references((): AnyPgColumn => stages.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    track: text("track").notNull().default("construction"), // 'construction' | 'procurement'
    status: text("status").notNull().default("pending"), // 'pending' | 'in_progress' | 'completed' | 'delayed'
    plannedStart: date("planned_start"),
    plannedEnd: date("planned_end"),
    actualStart: date("actual_start"),
    actualEnd: date("actual_end"),
    progress: integer("progress").notNull().default(0), // 0 - 100
    dependsOnId: integer("depends_on_id").references(
      (): AnyPgColumn => stages.id,
      { onDelete: "set null" },
    ),
    sortOrder: integer("sort_order").notNull().default(0),
    isPublic: boolean("is_public").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("stages_sort_order_idx").on(table.sortOrder),
    index("stages_parent_id_idx").on(table.parentId),
  ],
);

// ---------------------------------------------------------------------------
// 2. 房屋空间字典表（预留 camera_preset 供 Phase 5 Three.js 3D 展厅使用）
// ---------------------------------------------------------------------------
export type CameraPreset = {
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
};

export const rooms = pgTable(
  "rooms",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    areaSqm: numeric("area_sqm", { precision: 6, scale: 2 }),
    cameraPreset: jsonb("camera_preset").$type<CameraPreset | null>(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [index("rooms_sort_order_idx").on(table.sortOrder)],
);

// ---------------------------------------------------------------------------
// 3. 施工日记表
// ---------------------------------------------------------------------------
export const diaryEntries = pgTable(
  "diary_entries",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    content: text("content").notNull(),
    entryDate: date("entry_date").notNull(),
    stageId: integer("stage_id").references(() => stages.id, {
      onDelete: "set null",
    }),
    roomId: integer("room_id").references(() => rooms.id, {
      onDelete: "set null",
    }),
    tags: text("tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    coverMediaId: integer("cover_media_id"),
    locationName: text("location_name"),
    locationLat: doublePrecision("location_lat"),
    locationLng: doublePrecision("location_lng"),
    authorId: text("author_id"), // 'user1' | 'user2'
    isPublic: boolean("is_public").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("diary_entries_date_idx").on(table.entryDate),
    index("diary_entries_public_idx").on(table.isPublic, table.entryDate),
  ],
);

// ---------------------------------------------------------------------------
// 4. 备忘录表（新增：不绑定日期的碎片记录，支持置顶、标签、图片与可选公开）
// ---------------------------------------------------------------------------
export const memos = pgTable(
  "memos",
  {
    id: serial("id").primaryKey(),
    title: text("title"),
    content: text("content").notNull(),
    tags: text("tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    memoDate: date("memo_date"), // 可选快捷日期，设置后自动映射到年度热力图对应日期
    locationName: text("location_name"),
    locationLat: doublePrecision("location_lat"),
    locationLng: doublePrecision("location_lng"),
    authorId: text("author_id"), // 'user1' | 'user2'
    isPinned: boolean("is_pinned").notNull().default(false),
    isArchived: boolean("is_archived").notNull().default(false),
    isPublic: boolean("is_public").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("memos_pinned_updated_idx").on(
      table.isArchived,
      table.isPinned,
      table.updatedAt,
    ),
    index("memos_date_idx").on(table.memoDate),
  ],
);

// ---------------------------------------------------------------------------
// 5. 商家与材料比价表
// ---------------------------------------------------------------------------
export const vendorQuotes = pgTable(
  "vendor_quotes",
  {
    id: serial("id").primaryKey(),
    category: text("category").notNull(),
    vendorName: text("vendor_name").notNull(),
    contactInfo: text("contact_info"),
    quotedAmount: numeric("quoted_amount", { precision: 12, scale: 2 }),
    specs: jsonb("specs")
      .$type<Record<string, string | number | boolean | null>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    prosCons: text("pros_cons"),
    status: text("status").notNull().default("comparing"), // 'comparing' | 'selected' | 'rejected'
    isPublic: boolean("is_public").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("vendor_quotes_category_idx").on(table.category)],
);

// ---------------------------------------------------------------------------
// 6. R2 媒体与合同档案索引表（含公开/私有双桶标记与 model_3d 预留）
// ---------------------------------------------------------------------------
export const mediaAssets = pgTable(
  "media_assets",
  {
    id: serial("id").primaryKey(),
    bucketType: text("bucket_type").notNull(), // 'public' | 'private'
    objectKey: text("object_key").notNull().unique(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    width: integer("width"),
    height: integer("height"),
    category: text("category").notNull(), // 'site_photo' | 'hidden_work' | 'contract' | 'memo_image' | 'meal_photo' | 'model_3d'
    caption: text("caption"),
    diaryId: integer("diary_id").references(() => diaryEntries.id, {
      onDelete: "set null",
    }),
    stageId: integer("stage_id").references(() => stages.id, {
      onDelete: "set null",
    }),
    roomId: integer("room_id").references(() => rooms.id, {
      onDelete: "set null",
    }),
    memoId: integer("memo_id").references(() => memos.id, {
      onDelete: "set null",
    }),
    mealId: integer("meal_id"), // 关联三餐打卡（一对多多图）
    expenseId: integer("expense_id"), // 关联装修记账（一对多多图凭证）
    quoteId: integer("quote_id").references(() => vendorQuotes.id, {
      onDelete: "set null",
    }),
    isPublic: boolean("is_public").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("media_assets_diary_idx").on(table.diaryId),
    index("media_assets_memo_idx").on(table.memoId),
    index("media_assets_meal_idx").on(table.mealId),
    index("media_assets_expense_idx").on(table.expenseId),
    index("media_assets_category_public_idx").on(
      table.category,
      table.isPublic,
    ),
  ],
);

// ---------------------------------------------------------------------------
// 7. 装修预算与账目表
// ---------------------------------------------------------------------------
export type ExpensePaymentStage = {
  id: string;
  label: string;
  amount: number;
  paidAt: string;
  status: "paid" | "planned";
  note?: string;
};

export const expenses = pgTable(
  "expenses",
  {
    id: serial("id").primaryKey(),
    title: text("title").notNull(),
    category: text("category").notNull(),
    stageId: integer("stage_id").references(() => stages.id, {
      onDelete: "set null",
    }),
    roomId: integer("room_id").references(() => rooms.id, {
      onDelete: "set null",
    }),
    quoteId: integer("quote_id").references(() => vendorQuotes.id, {
      onDelete: "set null",
    }),
    budgetAmount: numeric("budget_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    paidAmount: numeric("paid_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    pendingAmount: numeric("pending_amount", { precision: 12, scale: 2 })
      .notNull()
      .default("0"),
    paymentStatus: text("payment_status").notNull().default("planned"), // 'planned' | 'deposit_paid' | 'fully_paid'
    vendorName: text("vendor_name"),
    paidAt: date("paid_at"),
    payments: jsonb("payments")
      .$type<ExpensePaymentStage[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    notes: text("notes"),
    isPublic: boolean("is_public").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("expenses_category_idx").on(table.category),
    index("expenses_stage_idx").on(table.stageId),
  ],
);

// ---------------------------------------------------------------------------
// 8. 阶段验收清单表
// ---------------------------------------------------------------------------
export const checklists = pgTable(
  "checklists",
  {
    id: serial("id").primaryKey(),
    stageId: integer("stage_id")
      .notNull()
      .references(() => stages.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    status: text("status").notNull().default("pending"), // 'pending' | 'passed' | 'issue'
    notes: text("notes"),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [index("checklists_stage_idx").on(table.stageId, table.sortOrder)],
);

// ---------------------------------------------------------------------------
// 9. 年度热力图每日任务表（融合原 year_2026_events）
// ---------------------------------------------------------------------------
export const dailyTasks = pgTable(
  "daily_tasks",
  {
    id: serial("id").primaryKey(),
    taskDate: date("task_date").notNull(),
    text: text("text").notNull(),
    status: text("status").notNull().default("todo"), // 'todo' | 'done' | 'giveup'
    sortOrder: integer("sort_order").notNull().default(0),
    stageId: integer("stage_id").references(() => stages.id, {
      onDelete: "set null",
    }),
    memoId: integer("memo_id").references(() => memos.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("daily_tasks_date_idx").on(table.taskDate, table.sortOrder),
  ],
);

// ---------------------------------------------------------------------------
// 10. 体重体脂记录表（融合原 year_weight_records）
// ---------------------------------------------------------------------------
export const weightRecords = pgTable(
  "weight_records",
  {
    id: serial("id").primaryKey(),
    // 手动录入写入当前登录用户 ('user1' | 'user2')；自动上报无 userId 时按体重区间（>= 65kg）兜底推断
    userId: text("user_id"),
    weightKg: numeric("weight_kg", { precision: 5, scale: 2 }).notNull(),
    impedance: numeric("impedance", { precision: 7, scale: 2 }),
    measuredAt: timestamp("measured_at", { withTimezone: true }).notNull(),
    measuredDate: date("measured_date").notNull(),
    measuredTime: text("measured_time").notNull(),
    timeSlot: text("time_slot").notNull(), // 'morning' | 'evening' | 'other'
    source: text("source").notNull().default("auto_push"), // 'auto_push' | 'manual_add' | 'manual_edit'
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("weight_records_measured_at_idx").on(table.measuredAt)],
);

// ---------------------------------------------------------------------------
// 11. 每日热力图元数据表（存储每日 Emoji 图标，替代原 year 的 meta-emoji）
// ---------------------------------------------------------------------------
export const dailyMeta = pgTable("daily_meta", {
  taskDate: date("task_date").primaryKey(),
  emoji: text("emoji"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ---------------------------------------------------------------------------
// 12. 三餐饮食打卡表（支持双用户、一起吃共享标记、自动压缩 WebP 配图）
// ---------------------------------------------------------------------------
export const meals = pgTable(
  "meals",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(), // 'user1' | 'user2'
    mealDate: date("meal_date").notNull(),
    mealType: text("meal_type").notNull(), // 'breakfast' | 'lunch' | 'dinner' | 'snack'
    note: text("note"),
    calories: integer("calories"),
    locationName: text("location_name"),
    locationLat: doublePrecision("location_lat"),
    locationLng: doublePrecision("location_lng"),
    isShared: boolean("is_shared").notNull().default(false), // 两人一起吃，拍一次双方共享
    mediaId: integer("media_id").references(() => mediaAssets.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("meals_date_user_idx").on(table.mealDate, table.userId),
  ],
);

// ---------------------------------------------------------------------------
// 13. 备忘录 / 三餐 自定义 Emoji 点赞表
// ---------------------------------------------------------------------------
export const itemReactions = pgTable(
  "item_reactions",
  {
    id: serial("id").primaryKey(),
    targetType: text("target_type").notNull(), // 'memo' | 'meal'
    targetId: integer("target_id").notNull(),
    userId: text("user_id").notNull(), // 'user1' | 'user2'
    emoji: text("emoji").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("item_reactions_unique_idx").on(
      table.targetType,
      table.targetId,
      table.userId,
      table.emoji,
    ),
    index("item_reactions_target_idx").on(table.targetType, table.targetId),
  ],
);

// ---------------------------------------------------------------------------
// 14. 备忘录 / 三餐 评论与 Boost 夸夸表
// ---------------------------------------------------------------------------
export const itemComments = pgTable(
  "item_comments",
  {
    id: serial("id").primaryKey(),
    targetType: text("target_type").notNull(), // 'memo' | 'meal'
    targetId: integer("target_id").notNull(),
    userId: text("user_id").notNull(), // 'user1' | 'user2'
    content: text("content").notNull(),
    isBoost: boolean("is_boost").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("item_comments_target_idx").on(
      table.targetType,
      table.targetId,
      table.createdAt,
    ),
  ],
);

// ---------------------------------------------------------------------------
// 15. 共同养成的虚拟花宝状态表（单行共享：id = 1）
// ---------------------------------------------------------------------------
export const petState = pgTable("pet_state", {
  id: integer("id").primaryKey().default(1),
  name: text("name").notNull().default("风铃花宝"),
  exp: integer("exp").notNull().default(0),
  hunger: integer("hunger").notNull().default(80), // 0 - 100
  mood: integer("mood").notNull().default(80), // 0 - 100
  cleanliness: integer("cleanliness").notNull().default(85), // 0 - 100
  dew: integer("dew").notNull().default(30), // 露珠币
  lowDays: integer("low_days").notNull().default(0), // 连续低状态天数
  isSick: boolean("is_sick").notNull().default(false),
  lastSettledDate: date("last_settled_date"), // YYYY-MM-DD (Asia/Shanghai)
  lastInteractionAt: timestamp("last_interaction_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ---------------------------------------------------------------------------
// 16. 虚拟花宝照料与互动日志表
// ---------------------------------------------------------------------------
export const petLogs = pgTable(
  "pet_logs",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id").notNull(), // 'user1' | 'user2' | 'system'
    action: text("action").notNull(), // 'meal' | 'meal_shared' | 'memo' | 'diary' | 'expense' | 'pat' | 'clean' | 'feed_dew' | 'cure_lotus' | 'decay' | 'rename'
    summary: text("summary").notNull(),
    expDelta: integer("exp_delta").notNull().default(0),
    dewDelta: integer("dew_delta").notNull().default(0),
    logDate: date("log_date").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("pet_logs_date_idx").on(table.logDate, table.createdAt),
    index("pet_logs_created_idx").on(table.createdAt),
  ],
);

// Export inferred types
export type Stage = typeof stages.$inferSelect;
export type NewStage = typeof stages.$inferInsert;
export type Room = typeof rooms.$inferSelect;
export type DiaryEntry = typeof diaryEntries.$inferSelect;
export type MediaAsset = typeof mediaAssets.$inferSelect;
export type Expense = typeof expenses.$inferSelect;
export type Checklist = typeof checklists.$inferSelect;
export type VendorQuote = typeof vendorQuotes.$inferSelect;
export type DailyTask = typeof dailyTasks.$inferSelect;
export type DailyMeta = typeof dailyMeta.$inferSelect;
export type Memo = typeof memos.$inferSelect;
export type WeightRecord = typeof weightRecords.$inferSelect;
export type Meal = typeof meals.$inferSelect;
export type ItemReaction = typeof itemReactions.$inferSelect;
export type ItemComment = typeof itemComments.$inferSelect;
export type PetState = typeof petState.$inferSelect;
export type PetLog = typeof petLogs.$inferSelect;
