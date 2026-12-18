export type PetMood = "normal" | "hungry" | "sick";
export type PetStageNum = 1 | 2 | 3 | 4;

export type PetStageInfo = {
  stage: PetStageNum;
  label: string;
  subtitle: string;
  minExp: number;
  nextExp: number | null;
  progressPct: number;
};

export type PetPayload = {
  id: number;
  name: string;
  exp: number;
  hunger: number;
  mood: number;
  cleanliness: number;
  dew: number;
  lowDays: number;
  isSick: boolean;
  lastSettledDate: string | null;
  stageInfo: PetStageInfo;
  visualMood: PetMood;
  spriteUrl: string;
  todayCounts: {
    pat: number;
    clean: number;
    synergyActive: boolean;
  };
};

export type PetLogItem = {
  id: number;
  userId: string;
  action: string;
  summary: string;
  expDelta: number;
  dewDelta: number;
  logDate: string;
  createdAt: string;
};

export const PET_STAGE_DEFS: ReadonlyArray<{
  stage: PetStageNum;
  label: string;
  subtitle: string;
  minExp: number;
  nextExp: number | null;
}> = [
  {
    stage: 1,
    label: "花苞期",
    subtitle: "悄悄蓄力的水蓝小花苞",
    minExp: 0,
    nextExp: 400,
  },
  {
    stage: 2,
    label: "幼芽期",
    subtitle: "冒出小嫩芽的风铃精灵",
    minExp: 400,
    nextExp: 2000,
  },
  {
    stage: 3,
    label: "成长期",
    subtitle: "舒展薄翼的元气小花宝",
    minExp: 2000,
    nextExp: 6000,
  },
  {
    stage: 4,
    label: "盛放期",
    subtitle: "满身星光的风铃小花神",
    minExp: 6000,
    nextExp: null,
  },
];

export const PET_DAILY_LIMITS = {
  pat: 3,
  clean: 2,
} as const;

export const PET_DEW_COSTS = {
  feed_dew: 10,
  cure_lotus: 15,
} as const;

export function resolvePetStage(exp: number): PetStageInfo {
  const safeExp = Math.max(0, Math.floor(exp));
  let matched = PET_STAGE_DEFS[0];
  for (const def of PET_STAGE_DEFS) {
    if (safeExp >= def.minExp) {
      matched = def;
    }
  }
  const progressPct =
    matched.nextExp === null
      ? 100
      : Math.min(
          100,
          Math.max(
            0,
            Math.round(
              ((safeExp - matched.minExp) /
                (matched.nextExp - matched.minExp)) *
                100,
            ),
          ),
        );
  return { ...matched, progressPct };
}

export function resolvePetMood(input: {
  isSick: boolean;
  hunger: number;
  mood: number;
  cleanliness: number;
}): PetMood {
  if (input.isSick) return "sick";
  if (input.hunger < 40 || input.mood < 35 || input.cleanliness < 35) {
    return "hungry";
  }
  return "normal";
}

export function getPetSpriteUrl(stage: PetStageNum, mood: PetMood): string {
  return `/pet/stage${stage}_${mood}.webp`;
}

export function pickPetSpeech(
  mood: PetMood,
  stage: PetStageNum,
  hunger: number,
  cleanliness: number,
): string {
  if (mood === "sick") {
    const lines = [
      "呜呜…头有点晕，喂我吃朵雪莲或发条食记吧",
      "花瓣蔫掉了…需要你们照顾一下我",
      "好久没一起记录啦，快帮我恢复元气吧",
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  }
  if (mood === "hungry") {
    if (hunger < 40) {
      const lines = [
        "肚子咕噜噜叫啦，今天吃了什么好吃的呀？",
        "好饿呀…上传一条食记我就能吃饱饱！",
        "风铃晃不动了，想吃你们分享的美食~",
      ];
      return lines[Math.floor(Math.random() * lines.length)];
    }
    if (cleanliness < 35) {
      return "身上沾了小露水灰尘，帮我泡泡澡吧~";
    }
    return "有点想你们了，摸摸我的头好不好？";
  }
  const stageLines: Record<PetStageNum, string[]> = {
    1: [
      "我在努力吸收露珠，很快就能发芽啦！",
      "今天也要记得好好吃饭哦~",
      "悄悄听你们聊装修，好期待新家！",
    ],
    2: [
      "头顶的新芽今天又长高了一点点！",
      "两人一起记录的话，我会成长得更快哦~",
      "摇一摇风铃，今天也是元气满满的一天！",
    ],
    3: [
      "翅膀亮晶晶的！随时可以陪你们逛页面~",
      "拖着我飞来飞去也完全没问题哦！",
      "记得多喝水、按时吃饭呀~",
    ],
    4: [
      "盛放的风铃花香送给最棒的你们！",
      "星光魔法加持，新家和生活都会顺顺利利！",
      "点我可以随时看我们的共同养成日志哦~",
    ],
  };
  const pool = stageLines[stage];
  return pool[Math.floor(Math.random() * pool.length)];
}
