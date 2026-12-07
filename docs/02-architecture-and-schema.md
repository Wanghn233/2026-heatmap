# 技术架构与数据模型设计

## 1. 技术栈定稿

| 层级 | 选型 | 说明 |
| :--- | :--- | :--- |
| **全栈框架** | Next.js 15 (App Router) + TypeScript | RSC 首屏渲染 + Route Handlers / Server Actions 同构开发 |
| **样式与组件** | Tailwind CSS v4 + Radix Primitives（按需） | 轻量无冗余依赖，自研甘特图与热力图组件 |
| **数据库** | Neon Postgres（Vercel Marketplace 原生集成） | 持久化存储、按需休眠不删数据，彻底告别 Redis 过期问题 |
| **ORM 与驱动** | Drizzle ORM + `@neondatabase/serverless` | 轻量零引擎、冷启动极快、类型安全迁移 |
| **对象存储** | Cloudflare R2 + `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` | 10 GB 免费存储 + 零出站流量费；预签名 URL 前端直传 |
| **图片压缩** | `browser-image-compression` | 前端上传前自动转 WebP，绕开 Vercel 4.5 MB 请求体限制 |
| **鉴权** | `jose` (HS256 JWT) + `HttpOnly` Cookie + `APP_PASSWORD` Bearer 兼容 | 单管理员极简鉴权，同时兼容外部 Cron 与体重自动上报 |
| **日历与工具** | `lunar-javascript` + `@dnd-kit/core`（拖拽排序） | 延续 `year` 的农历/节假日与任务拖拽体验 |
| **PWA 能力** | Next.js `app/manifest.ts` + 轻量 Service Worker（`@serwist/next` 或极简 `sw.js`） | 支持独立窗口启动、图标与亮暗状态栏配色、静态资源缓存与弱网离线提示 |

---

## 2. Cloudflare R2 双路径隐私设计

在同一个 R2 Bucket 中通过路径前缀与访问策略区分公开/私密文件（也可拆为公开/私有两个 Bucket，推荐**双 Bucket 物理隔离**更安全）：

- **`R2_PUBLIC_BUCKET`（绑定自定义域名 `cdn.yourdomain.com`）**
  - 存放：公开施工照片、公开备忘录插图。
  - 特点：开启 Cloudflare CDN 边缘缓存，公开页访问飞快，零出站费用。
- **`R2_PRIVATE_BUCKET`（关闭公开访问）**
  - 存放：水电隐蔽工程留底图、合同与报价单 PDF、票据截图、每周数据库 JSON 快照（`backups/YYYY-MM-DD.json`）。
  - 特点：仅管理员登录后，由后端校验权限并签发有效期 **5 分钟** 的预签名 GET URL 进行预览或下载。

### 上传链路
1. 客户端压缩图片（PDF 原样保留）→ 调用 `POST /api/upload/presign`（携带文件类型、大小、目标可见性 `public | private`）。
2. 服务端校验管理员 Cookie + MIME 白名单 + 大小限制（图片 ≤ 15 MB，PDF ≤ 30 MB）→ 返回 R2 预签名 `PUT` URL 与 `objectKey`。
3. 客户端直接 `PUT` 上传至 R2 → 上传成功后调用业务接口或 `POST /api/media` 将元数据写入 `media_assets` 表。

---

## 3. 数据库 Schema 设计（Neon Postgres / Drizzle ORM）

共 **10 张核心表**，按业务域划分为：装修核心（7 张）+ 个人日常融合（3 张）。

### 3.1 装修核心表

#### 1) `stages`（装修阶段与甘特图工序表）
| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | `serial` PK | 主键 |
| `parent_id` | `integer` FK -> `stages.id` (nullable) | 父阶段 ID，支持「主阶段 -> 子工序」两级甘特图 |
| `name` | `text` NOT NULL | 阶段/工序名称（如：水电改造、封窗生产） |
| `track` | `text` NOT NULL DEFAULT `'construction'` | 轨道：`construction`（现场硬装）/ `procurement`（定制与主材排期） |
| `status` | `text` NOT NULL DEFAULT `'pending'` | `pending` / `in_progress` / `completed` / `delayed` |
| `planned_start` | `date` | 计划开始日期 |
| `planned_end` | `date` | 计划结束日期 |
| `actual_start` | `date` | 实际开始日期 |
| `actual_end` | `date` | 实际结束日期 |
| `progress` | `integer` NOT NULL DEFAULT `0` | 完成百分比 0–100（可自动同步验收清单比例） |
| `depends_on_id` | `integer` FK -> `stages.id` (nullable) | 前置依赖工序 |
| `sort_order` | `integer` NOT NULL DEFAULT `0` | 展示排序 |
| `is_public` | `boolean` NOT NULL DEFAULT `true` | 是否在公开甘特图展示 |
| `created_at` / `updated_at` | `timestamptz` | 创建与更新时间 |

#### 2) `rooms`（房屋空间字典表）
| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | `serial` PK | 主键 |
| `name` | `text` NOT NULL | 空间名（客厅、主卧、阳台、厨房、卫生间、全屋等） |
| `area_sqm` | `numeric(6,2)` | 面积（平方米，可选） |
| `camera_preset` | `jsonb` (nullable) | 预留：Phase 5 Three.js 3D 模型该房间的相机机位与目标点坐标 |
| `sort_order` | `integer` NOT NULL DEFAULT `0` | 排序 |

#### 3) `diary_entries`（施工日记表）
| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | `serial` PK | 主键 |
| `title` | `text` NOT NULL | 日记标题 |
| `content` | `text` NOT NULL | Markdown 正文 |
| `entry_date` | `date` NOT NULL | 施工发生日期（`YYYY-MM-DD`） |
| `stage_id` | `integer` FK -> `stages.id` (nullable) | 关联装修阶段 |
| `room_id` | `integer` FK -> `rooms.id` (nullable) | 关联空间 |
| `tags` | `text[]` DEFAULT `'{}'` | 标签数组（如：`['验收', '踩坑']`） |
| `cover_media_id` | `integer` (nullable) | 封面图 ID |
| `is_public` | `boolean` NOT NULL DEFAULT `true` | 是否公开 |
| `created_at` / `updated_at` | `timestamptz` | 时间戳 |

#### 4) `media_assets`（R2 媒体与合同档案索引表）
| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | `serial` PK | 主键 |
| `bucket_type` | `text` NOT NULL | `public` / `private` |
| `object_key` | `text` NOT NULL UNIQUE | R2 对象路径 |
| `mime_type` | `text` NOT NULL | 如 `image/webp`、`application/pdf` |
| `size_bytes` | `integer` NOT NULL | 文件大小 |
| `width` / `height` | `integer` (nullable) | 图片宽高（用于前端防布局抖动） |
| `category` | `text` NOT NULL | `site_photo`（施工图）/ `hidden_work`（水电留底）/ `contract`（合同报价）/ `memo_image`（备忘配图）/ `model_3d`（预留：`.glb` 3D 模型） |
| `caption` | `text` | 备注说明 |
| `diary_id` | `integer` FK -> `diary_entries.id` (nullable) | 关联日记 |
| `stage_id` | `integer` FK -> `stages.id` (nullable) | 关联阶段 |
| `room_id` | `integer` FK -> `rooms.id` (nullable) | 关联空间 |
| `memo_id` | `integer` FK -> `memos.id` (nullable) | 关联备忘录 |
| `quote_id` | `integer` FK -> `vendor_quotes.id` (nullable) | 关联商家比价 |
| `is_public` | `boolean` NOT NULL DEFAULT `false` | 公开标记（与 `bucket_type` 一致） |
| `created_at` | `timestamptz` | 上传时间 |

#### 5) `expenses`（装修预算与账目表）
| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | `serial` PK | 主键 |
| `title` | `text` NOT NULL | 项目名称（如：封窗断桥铝尾款） |
| `category` | `text` NOT NULL | 品类（硬装基装 / 主材 / 门窗定制 / 软装家电 / 设计监理 / 其他） |
| `stage_id` | `integer` FK -> `stages.id` (nullable) | 关联阶段 |
| `room_id` | `integer` FK -> `rooms.id` (nullable) | 关联空间 |
| `quote_id` | `integer` FK -> `vendor_quotes.id` (nullable) | 由中标比价自动生成时关联 |
| `budget_amount` | `numeric(12,2)` DEFAULT `0` | 预算金额（元） |
| `paid_amount` | `numeric(12,2)` DEFAULT `0` | 已付金额（元） |
| `pending_amount` | `numeric(12,2)` DEFAULT `0` | 待付尾款（元） |
| `payment_status` | `text` NOT NULL DEFAULT `'planned'` | `planned` / `deposit_paid` / `fully_paid` |
| `vendor_name` | `text` | 商家/收款方 |
| `paid_at` | `date` | 付款日期 |
| `notes` | `text` | 备注 |
| `is_public` | `boolean` NOT NULL DEFAULT `false` | 是否计入公开汇总 |
| `created_at` / `updated_at` | `timestamptz` | 时间戳 |

#### 6) `checklists`（阶段验收清单表）
| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | `serial` PK | 主键 |
| `stage_id` | `integer` FK -> `stages.id` NOT NULL | 所属装修阶段 |
| `title` | `text` NOT NULL | 检查项名称（如：水管打压 0.8MPa 保压 30 分钟） |
| `status` | `text` NOT NULL DEFAULT `'pending'` | `pending` / `passed` / `issue`（需整改） |
| `notes` | `text` | 验收记录与整改说明 |
| `checked_at` | `timestamptz` | 验收时间 |
| `sort_order` | `integer` NOT NULL DEFAULT `0` | 排序 |

#### 7) `vendor_quotes`（商家与材料比价表）
| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | `serial` PK | 主键 |
| `category` | `text` NOT NULL | 比价品类（如：阳台封窗、全屋定制、瓷砖） |
| `vendor_name` | `text` NOT NULL | 商家/品牌名称 |
| `contact_info` | `text` | 联系人/电话/地址（仅私密） |
| `quoted_amount` | `numeric(12,2)` | 报价总额（元） |
| `specs` | `jsonb` DEFAULT `'{}'` | 结构化参数对比（如壁厚、型材、五金、玻璃规格、计价方式） |
| `pros_cons` | `text` | 优缺点与避坑备注 |
| `status` | `text` NOT NULL DEFAULT `'comparing'` | `comparing` / `selected`（中标）/ `rejected` |
| `is_public` | `boolean` NOT NULL DEFAULT `false` | 是否公开分享攻略（公开时自动脱敏 `contact_info`） |
| `created_at` / `updated_at` | `timestamptz` | 时间戳 |

---

### 3.2 个人日常与 `year` 融合表

#### 8) `daily_tasks`（年度热力图每日任务表，替代原 `year_2026_events`）
| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | `serial` PK | 主键 |
| `task_date` | `date` NOT NULL | 任务日期（`YYYY-MM-DD`，加索引） |
| `text` | `text` NOT NULL | 任务内容 |
| `status` | `text` NOT NULL DEFAULT `'todo'` | `todo` / `done` / `giveup` |
| `sort_order` | `integer` NOT NULL DEFAULT `0` | 当日拖拽排序 |
| `stage_id` | `integer` FK -> `stages.id` (nullable) | 可选关联装修阶段 |
| `memo_id` | `integer` FK -> `memos.id` (nullable) | 可选关联来源备忘录（支持备忘一键转待办） |
| `created_at` / `updated_at` | `timestamptz` | 时间戳 |

#### 9) `memos`（备忘录表，新增）
| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | `serial` PK | 主键 |
| `title` | `text` | 可选标题 |
| `content` | `text` NOT NULL | Markdown 正文 |
| `tags` | `text[]` DEFAULT `'{}'` | 标签（如 `#装修` `#尺寸` `#生活`） |
| `memo_date` | `date` (nullable，加索引) | 可选快捷日期（今天/明天/自定义），设置后自动在热力图当天展示 |
| `is_pinned` | `boolean` NOT NULL DEFAULT `false` | 置顶标记 |
| `is_archived` | `boolean` NOT NULL DEFAULT `false` | 归档标记 |
| `is_public` | `boolean` NOT NULL DEFAULT `false` | 公开开关 |
| `created_at` / `updated_at` | `timestamptz` | 时间戳 |

#### 10) `weight_records`（体重体脂记录表，替代原 `year_weight_records`）
| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id` | `serial` PK | 主键 |
| `weight_kg` | `numeric(5,2)` NOT NULL | 体重（kg） |
| `impedance` | `numeric(7,2)` | 生物电阻抗（可选） |
| `measured_at` | `timestamptz` NOT NULL | 测量时间（加倒序索引） |
| `measured_date` | `date` NOT NULL | UTC+8 日期 |
| `measured_time` | `text` NOT NULL | UTC+8 时间 `HH:mm:ss` |
| `time_slot` | `text` NOT NULL | `morning` / `evening` / `other` |
| `source` | `text` NOT NULL DEFAULT `'auto_push'` | `auto_push` / `manual_add` / `manual_edit` |
| `created_at` | `timestamptz` | 写入时间 |

---

## 4. 路由与 API 规划

### 页面路由
- **公开区**：
  - `/` — 装修日记公开首页（顶部紧凑甘特进度 + 日记时间线）
  - `/schedule` — 完整装修工期甘特图（双轨道 + 计划/实际对比）
  - `/diary/[id]` — 日记详情与图集
  - `/gallery` — 公开施工图库
  - `/login` — 管理员登录页
- **私密工作台（Middleware 鉴权拦截）**：
  - `/studio` — 工作台总览（今日待办 + 置顶备忘 + 装修当前阶段 + 快捷录入）
  - `/studio/year` — 年度热力图与每日任务抽屉
  - `/studio/memos` — 备忘录（快捷发布 + 置顶 + 标签检索）
  - `/studio/weight` — 体重趋势与记录管理
  - `/studio/renovation/diary` — 日记管理与发布
  - `/studio/renovation/schedule` — 甘特图与阶段排期编辑
  - `/studio/renovation/budget` — 预算与记账看板
  - `/studio/renovation/checklists` — 阶段验收清单
  - `/studio/renovation/quotes` — 商家与材料比价
  - `/studio/renovation/archive` — 水电留底与私有合同档案

### 核心 API 端点
- `POST /api/auth/login`、`POST /api/auth/logout` — 管理员会话登录/登出
- `POST /api/upload/presign`、`GET /api/media/[id]/signed-url` — R2 直传预签名与私有文件短时访问链接
- `GET/POST/PATCH/DELETE /api/events` — 每日热力图任务（兼容原结构，底层改为 Postgres）
- `GET/POST/PATCH/DELETE /api/weight` — 体重记录（完整保留 Bearer Token 鉴权兼容外部推送）
- `GET/POST /api/notify` — 企微 AI 早晚报（Vercel Cron 定时调用，聚合日常任务 + 装修待办 + 置顶备忘）
- `GET/POST /api/cron/backup` — 每周全库 JSON 快照备份至 R2 私有桶
- 其余装修业务 CRUD 优先采用 Next.js Server Actions + Zod 校验，减少样板接口代码。

---

## 5. 远期扩展预留：Blender + Three.js 3D 展示（Phase 5）

当前阶段不引入 3D 依赖包，但底层已做好零重构预留：

- **资产管线**：Blender 导出 **`.glb`（glTF 2.0 二进制）**，开启 **Draco 几何压缩 + WebP/KTX2 纹理压缩**（单模型目标控制在 5–15 MB，兼顾移动端流畅加载）。
- **存储与分发**：直接存放于 **`R2_PUBLIC_BUCKET`**（零出站流量费 + Cloudflare CDN 缓存）；配置 R2 CORS 时一并放行公开域名的 `GET` 跨域请求，避免后续 WebGL 加载 `.glb` 报跨域错。
- **前端按需加载**：未来新增独立路由 `/model`，通过 `next/dynamic(..., { ssr: false })` 懒加载 `three` + `@react-three/fiber` + `@react-three/drei`，完全不影响手机端 PWA 首页日记与甘特图的首屏包体积。
- **移动端 WebGL 性能约束**：限制移动端像素比 `dpr={[1, 1.5]}`，关闭高开销实时阴影改用烘焙贴图，避免手机发热卡顿。
- **空间联动**：借助 `rooms.camera_preset` 与 `media_assets`（`category = 'model_3d'`），未来可在 3D 户型中一键飞入客厅/阳台/厨房视角，并联动侧栏展示该房间的施工日记与水电隐蔽工程图。
