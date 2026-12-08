export type DemoStage = {
  id: number;
  parentId: number | null;
  name: string;
  track: "construction" | "procurement";
  status: "pending" | "in_progress" | "completed" | "delayed";
  plannedStart: string;
  plannedEnd: string;
  actualStart: string | null;
  actualEnd: string | null;
  progress: number;
  isPublic: boolean;
  notes?: string;
};

export type DemoDiary = {
  id: number;
  title: string;
  content: string;
  entryDate: string;
  stageId: number;
  stageName: string;
  roomName: string;
  images: { url: string; caption: string }[];
  locationName?: string | null;
  isPublic: boolean;
};

export type DemoTask = {
  id: number;
  taskDate: string;
  text: string;
  status: "todo" | "done" | "giveup";
  stageName?: string;
  memoId?: number;
};

export type DemoMemo = {
  id: number;
  title?: string;
  content: string;
  tags: string[];
  memoDate: string | null;
  locationName?: string | null;
  isPinned: boolean;
  isPublic: boolean;
  updatedAt: string;
};

export type DemoExpense = {
  id: number;
  title: string;
  category: string;
  budgetAmount: number;
  paidAmount: number;
  pendingAmount: number;
  paymentStatus: "planned" | "deposit_paid" | "fully_paid";
  vendorName: string;
};

export type DemoChecklist = {
  id: number;
  stageName: string;
  title: string;
  status: "pending" | "passed" | "issue";
  notes?: string;
};

export type DemoQuote = {
  id: number;
  category: string;
  vendorName: string;
  quotedAmount: number;
  specs: string;
  status: "comparing" | "selected" | "rejected";
};

export type DemoWeight = {
  id: number;
  measuredDate: string;
  measuredTime: string;
  timeSlot: "morning" | "evening";
  weightKg: number;
  impedance: number | null;
};

export const DEMO_TODAY = "2026-12-06";

export const DEMO_STAGES: DemoStage[] = [
  {
    id: 1,
    parentId: null,
    name: "量房与平面定稿",
    track: "construction",
    status: "completed",
    plannedStart: "2026-11-10",
    plannedEnd: "2026-11-17",
    actualStart: "2026-11-10",
    actualEnd: "2026-11-16",
    progress: 100,
    isPublic: true,
    notes: "完成全屋精准复尺，确定阳台纳入客厅与厨房半开放格局。",
  },
  {
    id: 2,
    parentId: null,
    name: "主体拆改与砌墙",
    track: "construction",
    status: "completed",
    plannedStart: "2026-11-18",
    plannedEnd: "2026-11-26",
    actualStart: "2026-11-18",
    actualEnd: "2026-11-27",
    progress: 100,
    isPublic: true,
    notes: "非承重墙拆除、新建轻质砖墙植筋挂网，建筑垃圾清运完毕。",
  },
  {
    id: 3,
    parentId: null,
    name: "水电改造与验收",
    track: "construction",
    status: "in_progress",
    plannedStart: "2026-11-28",
    plannedEnd: "2026-12-09",
    actualStart: "2026-11-28",
    actualEnd: null,
    progress: 75,
    isPublic: true,
    notes: "已完成强弱电开槽布管与厨房 4 平方专线，明日安排水管打压验收。",
  },
  {
    id: 4,
    parentId: null,
    name: "防水与泥瓦贴砖",
    track: "construction",
    status: "pending",
    plannedStart: "2026-12-11",
    plannedEnd: "2026-12-26",
    actualStart: null,
    actualEnd: null,
    progress: 0,
    isPublic: true,
    notes: "卫生间刚柔防水 + 48 小时闭水试验，随后 750×1500 浅水泥灰通铺。",
  },
  {
    id: 5,
    parentId: null,
    name: "木工吊顶与基层",
    track: "construction",
    status: "pending",
    plannedStart: "2026-12-27",
    plannedEnd: "2027-01-05",
    actualStart: null,
    actualEnd: null,
    progress: 0,
    isPublic: true,
  },
  {
    id: 6,
    parentId: null,
    name: "油漆批腻子刷漆",
    track: "construction",
    status: "pending",
    plannedStart: "2027-01-06",
    plannedEnd: "2027-01-18",
    actualStart: null,
    actualEnd: null,
    progress: 0,
    isPublic: true,
  },
  {
    id: 11,
    parentId: null,
    name: "17F 阳台封窗生产",
    track: "procurement",
    status: "delayed",
    plannedStart: "2026-11-20",
    plannedEnd: "2026-12-05",
    actualStart: "2026-11-21",
    actualEnd: null,
    progress: 85,
    isPublic: true,
    notes: "断桥铝 108 系列 2.0mm 壁厚型材已下料，三玻两腔中空玻璃排产延期约 3 天。",
  },
  {
    id: 12,
    parentId: null,
    name: "全屋定制初尺与排产",
    track: "procurement",
    status: "in_progress",
    plannedStart: "2026-11-29",
    plannedEnd: "2027-01-08",
    actualStart: "2026-11-30",
    actualEnd: null,
    progress: 30,
    isPublic: true,
    notes: "已完成初尺与图纸一轮评审，待泥瓦贴砖完工后安排精准复尺。",
  },
  {
    id: 13,
    parentId: null,
    name: "柔光瓷砖备货与加工",
    track: "procurement",
    status: "completed",
    plannedStart: "2026-11-25",
    plannedEnd: "2026-12-04",
    actualStart: "2026-11-25",
    actualEnd: "2026-12-03",
    progress: 100,
    isPublic: true,
    notes: "750×1500 柔光砖已锁仓，下周四水电验收完即通知送货上楼。",
  },
];

export const DEMO_DIARIES: DemoDiary[] = [
  {
    id: 101,
    title: "水电布管收尾：强弱电锡纸屏蔽与厨房专线复核",
    content:
      "今天去工地逐个房间对照点位图核了一遍。客厅电视墙预埋了 50 管穿线，强弱电交叉处都包好了防干扰锡纸，间距保持在 30cm 以上。顺手把全屋管线高清图拍齐了，之后打孔装吊柜就不用提心吊胆。",
    entryDate: "2026-12-06",
    stageId: 3,
    stageName: "水电改造与验收",
    roomName: "客厅",
    images: [
      { url: "/demo/plumbing-mep.svg", caption: "冷热水走顶与强弱电管线复核" },
    ],
    isPublic: true,
  },
  {
    id: 102,
    title: "17 楼阳台封窗复尺确认：壁厚 2.0mm + PA66 隔热条",
    content:
      "高层风压大，最终敲定了 108 系列断桥铝，主型材实测 2.0mm，玻璃选了三玻两腔带 3C 钢化认证。商家反馈中空玻璃排产稍微紧一点，比原计划晚 3 天进场安装，正好卡在泥瓦贴砖之前，不耽误总工期。",
    entryDate: "2026-12-03",
    stageId: 11,
    stageName: "17F 阳台封窗生产",
    roomName: "阳台",
    images: [
      { url: "/demo/balcony-window.svg", caption: "南向阳台 4280mm 封窗立面分格方案" },
    ],
    isPublic: true,
  },
  {
    id: 103,
    title: "全屋主材色板定调：建筑白墙面配浅水泥灰柔光砖",
    content:
      "把乳胶漆色卡、750×1500 柔光砖小样和爱格浅橡木柜门样块拿到自然光下比了一下午。整体走克制清爽的冷中性色调，减少视觉杂乱感，后期靠软装和绿植提气色。",
    entryDate: "2026-11-29",
    stageId: 12,
    stageName: "全屋定制初尺与排产",
    roomName: "全屋",
    images: [
      { url: "/demo/material-board.svg", caption: "墙面、地砖与柜门自然光色板对比" },
    ],
    isPublic: true,
  },
  {
    id: 104,
    title: "平面布局与动线定稿，正式进入施工阶段",
    content:
      "拆除了阳台与客厅之间的非承重门垛，南北通透感瞬间拉满。厨房保留半开放玻璃推拉门，既隔油烟又不挡采光。所有插座点位和空调风口位置全部落到图纸上。",
    entryDate: "2026-11-16",
    stageId: 1,
    stageName: "量房与平面定稿",
    roomName: "全屋",
    images: [
      { url: "/demo/floorplan.svg", caption: "最终施工平面布局图 1:50" },
    ],
    isPublic: true,
  },
];

export const DEMO_GALLERY = [
  {
    id: 1,
    url: "/demo/plumbing-mep.svg",
    caption: "客厅冷热水与强弱电管线复核",
    stageName: "水电改造与验收",
    roomName: "客厅",
    date: "2026-12-06",
  },
  {
    id: 2,
    url: "/demo/balcony-window.svg",
    caption: "17F 阳台封窗 4280mm 立面分格",
    stageName: "17F 阳台封窗生产",
    roomName: "阳台",
    date: "2026-12-03",
  },
  {
    id: 3,
    url: "/demo/material-board.svg",
    caption: "墙面、地砖与柜门色板小样",
    stageName: "全屋定制初尺与排产",
    roomName: "全屋",
    date: "2026-11-29",
  },
  {
    id: 4,
    url: "/demo/floorplan.svg",
    caption: "全屋平面布局与动线定稿 1:50",
    stageName: "量房与平面定稿",
    roomName: "全屋",
    date: "2026-11-16",
  },
];

export const DEMO_DAILY_TASKS: DemoTask[] = [
  { id: 1, taskDate: "2026-12-06", text: "确认水电打压验收预约时间", status: "todo", stageName: "水电改造与验收" },
  { id: 2, taskDate: "2026-12-06", text: "跟进封窗厂三玻两腔玻璃出货进度", status: "todo", stageName: "17F 阳台封窗生产", memoId: 2 },
  { id: 3, taskDate: "2026-12-06", text: "工地现场拍摄水电走管留底图", status: "done", stageName: "水电改造与验收" },
  { id: 4, taskDate: "2026-12-06", text: "整理本周装修支出定金台账", status: "done" },
  { id: 5, taskDate: "2026-12-05", text: "核对全屋定制橱柜水电点位图", status: "done", stageName: "全屋定制初尺与排产" },
  { id: 6, taskDate: "2026-12-05", text: "去建材市场看美缝色板", status: "giveup" },
  { id: 7, taskDate: "2026-12-04", text: "支付瓷砖锁仓定金 3000 元", status: "done", stageName: "柔光瓷砖备货与加工" },
  { id: 8, taskDate: "2026-12-03", text: "阳台封窗最终立面图签字确认", status: "done", stageName: "17F 阳台封窗生产" },
  { id: 9, taskDate: "2026-12-01", text: "水电开槽巡检，确认无横槽超长", status: "done", stageName: "水电改造与验收" },
  { id: 10, taskDate: "2026-11-28", text: "水电技术交底与点位放样", status: "done", stageName: "水电改造与验收" },
  { id: 11, taskDate: "2026-11-24", text: "砌墙植筋与挂钢丝网抽检", status: "done", stageName: "主体拆改与砌墙" },
  { id: 12, taskDate: "2026-12-08", text: "水电正式打压与整体验收", status: "todo", stageName: "水电改造与验收" },
];

export const DEMO_MEMOS: DemoMemo[] = [
  {
    id: 1,
    title: "水电验收必查 5 条规范",
    content:
      "1. 冷热水管左热右冷，间距 15cm；\n2. 打压 0.8MPa 保压 30 分钟掉压 ≤ 0.05MPa；\n3. 强弱电交叉处包锡纸，平行间距 ≥ 30cm；\n4. 厨房、卫生间、空调均走独立 4 平方专线；\n5. 拍摄全屋 VR 或按墙面编号留底图。",
    tags: ["水电规范", "验收"],
    memoDate: "2026-12-08",
    isPinned: true,
    isPublic: true,
    updatedAt: "2026-12-06",
  },
  {
    id: 2,
    title: "17 楼断桥铝封窗核对清单",
    content:
      "主型材壁厚实测 2.0mm（卡尺复测）；隔热条认准 PA66 GF25 尼龙条而非 PVC；五金选好博或格屋；玻璃四角必须带 3C 钢化标与中空铝条折弯一体工艺；外沿防水打耐候结构胶。",
    tags: ["封窗", "学习笔记"],
    memoDate: "2026-12-06",
    isPinned: true,
    isPublic: false,
    updatedAt: "2026-12-05",
  },
  {
    id: 3,
    title: "全屋色号与瓷砖规格备忘",
    content:
      "墙面乳胶漆：立邦 NN0020-4（建筑白，两底两面）；\n客厅地砖：750×1500 浅水泥灰柔光砖，留缝 2mm 配哑光聚脲美缝；\n全屋柜门：爱格 H1145 浅橡木纹 + 肤感白。",
    tags: ["主材", "尺寸色号"],
    memoDate: null,
    isPinned: false,
    isPublic: false,
    updatedAt: "2026-11-29",
  },
  {
    id: 4,
    title: "工长与核心商家联系方式",
    content:
      "水电工长：张师傅（现场沟通顺畅，提前一天约打压）\n封窗复尺：李工（已加微信，安装前一天确认吊装方案）\n瓷砖库房：周四可安排送货上楼",
    tags: ["联系人", "装修"],
    memoDate: null,
    isPinned: false,
    isPublic: false,
    updatedAt: "2026-11-26",
  },
];

export const DEMO_EXPENSES: DemoExpense[] = [
  { id: 1, title: "硬装基装首期款（拆改+水电）", category: "硬装基装", budgetAmount: 65000, paidAmount: 26000, pendingAmount: 39000, paymentStatus: "deposit_paid", vendorName: "独立施工队" },
  { id: 2, title: "17F 阳台断桥铝封窗", category: "门窗定制", budgetAmount: 16800, paidAmount: 8400, pendingAmount: 8400, paymentStatus: "deposit_paid", vendorName: "墨瑟/系统窗专卖" },
  { id: 3, title: "全屋柔光瓷砖（含加工上楼）", category: "主材", budgetAmount: 14500, paidAmount: 3000, pendingAmount: 11500, paymentStatus: "deposit_paid", vendorName: "富森美主材馆" },
  { id: 4, title: "全屋定制衣柜与橱柜", category: "门窗定制", budgetAmount: 42000, paidAmount: 2000, pendingAmount: 40000, paymentStatus: "deposit_paid", vendorName: "本地爱格授权工厂" },
];

export const DEMO_CHECKLISTS: DemoChecklist[] = [
  { id: 1, stageName: "水电改造与验收", title: "强弱电交叉处锡纸包裹，间距 ≥ 30cm", status: "passed" },
  { id: 2, stageName: "水电改造与验收", title: "厨房、卫浴、空调均走独立 4 平方专线", status: "passed" },
  { id: 3, stageName: "水电改造与验收", title: "冷热水管打压 0.8MPa 保压 30 分钟", status: "pending", notes: "预约 12-08 现场打压" },
  { id: 4, stageName: "17F 阳台封窗生产", title: "型材壁厚卡尺实测 2.0mm + PA66 隔热条", status: "passed" },
  { id: 5, stageName: "17F 阳台封窗生产", title: "三玻两腔玻璃 3C 标识与发泡胶饱满度", status: "pending" },
];

export const DEMO_QUOTES: DemoQuote[] = [
  { id: 1, category: "阳台封窗", vendorName: "A 品牌系统窗（已选定）", quotedAmount: 16800, specs: "108 系列 · 2.0mm · PA66 隔热条 · 三玻两腔 · 好博五金", status: "selected" },
  { id: 2, category: "阳台封窗", vendorName: "B 品牌门窗门店", quotedAmount: 19200, specs: "110 系列 · 2.0mm · 格屋五金 · 含高空吊装费另算", status: "rejected" },
  { id: 3, category: "全屋定制", vendorName: "本地爱格授权厂（已选定）", quotedAmount: 42000, specs: "爱格 W1000/H1145 · 百隆铰链 · PUR 封边", status: "selected" },
];

export const DEMO_DAY_EMOJIS: Record<string, string> = {
  "2026-11-16": "🏠",
  "2026-11-24": "🧱",
  "2026-11-28": "📐",
  "2026-11-29": "🎨",
  "2026-12-01": "🔨",
  "2026-12-03": "🪟",
  "2026-12-06": "⚡",
  "2026-12-08": "🔧",
};

export const DEMO_WEIGHTS: DemoWeight[] = [
  { id: 1, measuredDate: "2026-12-06", measuredTime: "07:25:00", timeSlot: "morning", weightKg: 68.4, impedance: 512 },
  { id: 2, measuredDate: "2026-12-05", measuredTime: "07:30:00", timeSlot: "morning", weightKg: 68.7, impedance: 515 },
  { id: 3, measuredDate: "2026-12-03", measuredTime: "07:18:00", timeSlot: "morning", weightKg: 68.9, impedance: 518 },
  { id: 4, measuredDate: "2026-12-01", measuredTime: "07:40:00", timeSlot: "morning", weightKg: 69.2, impedance: 520 },
  { id: 5, measuredDate: "2026-11-28", measuredTime: "07:22:00", timeSlot: "morning", weightKg: 69.5, impedance: 524 },
];
