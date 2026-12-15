export type DimensionId = "weight" | "volume" | "count" | "length";

export type UnitOption = {
  id: string;
  label: string;
  toBase: number;
};

export type NormOption = {
  value: number;
  label: string;
  shortLabel: string;
};

export type DimensionConfig = {
  id: DimensionId;
  label: string;
  baseUnitLabel: string;
  defaultUnit: string;
  defaultNormValue: number;
  units: UnitOption[];
  normOptions: NormOption[];
};

export const DIMENSIONS: Record<DimensionId, DimensionConfig> = {
  weight: {
    id: "weight",
    label: "重量",
    baseUnitLabel: "g",
    defaultUnit: "g",
    defaultNormValue: 500,
    units: [
      { id: "g", label: "g", toBase: 1 },
      { id: "kg", label: "kg", toBase: 1000 },
      { id: "jin", label: "斤", toBase: 500 },
      { id: "liang", label: "两", toBase: 50 },
    ],
    normOptions: [
      { value: 50, label: "每 50g (1两)", shortLabel: "50g" },
      { value: 100, label: "每 100g", shortLabel: "100g" },
      { value: 500, label: "每 500g (1斤)", shortLabel: "500g" },
      { value: 1000, label: "每 1kg", shortLabel: "1kg" },
    ],
  },
  volume: {
    id: "volume",
    label: "体积",
    baseUnitLabel: "ml",
    defaultUnit: "ml",
    defaultNormValue: 1000,
    units: [
      { id: "ml", label: "ml", toBase: 1 },
      { id: "L", label: "L", toBase: 1000 },
    ],
    normOptions: [
      { value: 100, label: "每 100ml", shortLabel: "100ml" },
      { value: 500, label: "每 500ml", shortLabel: "500ml" },
      { value: 1000, label: "每 1L", shortLabel: "1L" },
    ],
  },
  count: {
    id: "count",
    label: "计数",
    baseUnitLabel: "个",
    defaultUnit: "个",
    defaultNormValue: 1,
    units: [
      { id: "个", label: "个", toBase: 1 },
      { id: "抽", label: "抽", toBase: 1 },
      { id: "片", label: "片", toBase: 1 },
      { id: "包", label: "包", toBase: 1 },
      { id: "件", label: "件", toBase: 1 },
    ],
    normOptions: [
      { value: 1, label: "每 1 个", shortLabel: "1个" },
      { value: 10, label: "每 10 个", shortLabel: "10个" },
      { value: 100, label: "每 100 个", shortLabel: "100个" },
    ],
  },
  length: {
    id: "length",
    label: "长度",
    baseUnitLabel: "cm",
    defaultUnit: "m",
    defaultNormValue: 100,
    units: [
      { id: "cm", label: "cm", toBase: 1 },
      { id: "m", label: "m", toBase: 100 },
    ],
    normOptions: [
      { value: 100, label: "每 1m", shortLabel: "1m" },
      { value: 1000, label: "每 10m", shortLabel: "10m" },
    ],
  },
};

export const DIMENSION_LIST: DimensionConfig[] = [
  DIMENSIONS.weight,
  DIMENSIONS.volume,
  DIMENSIONS.count,
  DIMENSIONS.length,
];

export type SpecSegment = {
  id: string;
  amount: string;
  unit: string;
  count: string;
};

export type CompareItem = {
  id: string;
  name: string;
  price: string;
  specs: SpecSegment[];
};

export type CompareGroup = {
  id: string;
  name: string;
  dimension: DimensionId;
  normValue: number;
  budget: string;
  items: CompareItem[];
  updatedAt: number;
};

export type UnitPriceStore = {
  activeGroupId: string;
  groups: CompareGroup[];
};

export const UNIT_PRICE_STORAGE_KEY = "shiguangzhi:tools:unit_price:v1";

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createSpec(dimension: DimensionId): SpecSegment {
  return {
    id: makeId("sp"),
    amount: "",
    unit: DIMENSIONS[dimension].defaultUnit,
    count: "1",
  };
}

export function createItem(dimension: DimensionId): CompareItem {
  return {
    id: makeId("it"),
    name: "",
    price: "",
    specs: [createSpec(dimension)],
  };
}

export function createGroup(
  name: string,
  dimension: DimensionId = "weight",
): CompareGroup {
  return {
    id: makeId("grp"),
    name,
    dimension,
    normValue: DIMENSIONS[dimension].defaultNormValue,
    budget: "",
    items: [createItem(dimension), createItem(dimension)],
    updatedAt: Date.now(),
  };
}

export function createDefaultStore(): UnitPriceStore {
  const first = createGroup("默认比价", "weight");
  return {
    activeGroupId: first.id,
    groups: [first],
  };
}

/**
 * Parses positive numeric input or simple multiplication expressions like "3*10" / "3×10".
 */
export function parseCountExpr(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 1;
  const parts = trimmed.split(/[*×xX]/);
  let product = 1;
  for (const part of parts) {
    const n = Number(part.trim());
    if (!Number.isFinite(n) || n <= 0) return 0;
    product *= n;
  }
  return product;
}

export function getUnitFactor(dimension: DimensionId, unitId: string): number {
  const found = DIMENSIONS[dimension].units.find((u) => u.id === unitId);
  return found ? found.toBase : 1;
}

export type EvaluatedItem = {
  valid: boolean;
  priceNum: number;
  totalBaseQty: number;
  unitPricePerBase: number;
  normalizedPrice: number;
  budgetResult: {
    budgetNum: number;
    wholePacks: number;
    wholeSpent: number;
    wholeRemaining: number;
    wholeTotalBaseQty: number;
    exactPacks: number;
    exactTotalBaseQty: number;
  } | null;
};

export function evaluateCompareItem(
  item: CompareItem,
  dimension: DimensionId,
  normValue: number,
  budgetStr: string,
): EvaluatedItem {
  const priceNum = Number(item.price.trim());
  let totalBaseQty = 0;

  for (const seg of item.specs) {
    const amt = Number(seg.amount.trim());
    if (!Number.isFinite(amt) || amt <= 0) continue;
    const cnt = parseCountExpr(seg.count);
    if (!Number.isFinite(cnt) || cnt <= 0) continue;
    totalBaseQty += amt * getUnitFactor(dimension, seg.unit) * cnt;
  }

  const valid =
    Number.isFinite(priceNum) &&
    priceNum > 0 &&
    Number.isFinite(totalBaseQty) &&
    totalBaseQty > 0;

  if (!valid) {
    return {
      valid: false,
      priceNum: 0,
      totalBaseQty: 0,
      unitPricePerBase: 0,
      normalizedPrice: 0,
      budgetResult: null,
    };
  }

  const unitPricePerBase = priceNum / totalBaseQty;
  const normalizedPrice = unitPricePerBase * normValue;

  const budgetNum = Number(budgetStr.trim());
  let budgetResult: EvaluatedItem["budgetResult"] = null;
  if (Number.isFinite(budgetNum) && budgetNum > 0) {
    const wholePacks = Math.floor(budgetNum / priceNum);
    const wholeSpent = wholePacks * priceNum;
    const wholeRemaining = Math.max(0, budgetNum - wholeSpent);
    const exactPacks = budgetNum / priceNum;
    budgetResult = {
      budgetNum,
      wholePacks,
      wholeSpent,
      wholeRemaining,
      wholeTotalBaseQty: wholePacks * totalBaseQty,
      exactPacks,
      exactTotalBaseQty: exactPacks * totalBaseQty,
    };
  }

  return {
    valid: true,
    priceNum,
    totalBaseQty,
    unitPricePerBase,
    normalizedPrice,
    budgetResult,
  };
}

export function formatNumberCompact(n: number, maxDecimals = 2): string {
  if (!Number.isFinite(n)) return "0";
  return Number(n.toFixed(maxDecimals)).toString();
}

export function formatMoney(n: number): string {
  if (!Number.isFinite(n)) return "0.00";
  if (n === 0) return "0";
  if (Math.abs(n) >= 1) return n.toFixed(2);
  if (Math.abs(n) >= 0.01) return n.toFixed(3).replace(/0$/, "");
  return n.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
}

export function formatBaseQty(
  baseQty: number,
  dimension: DimensionId,
  preferredCountUnit?: string,
): string {
  if (!Number.isFinite(baseQty) || baseQty <= 0) return "0";
  switch (dimension) {
    case "weight":
      if (baseQty >= 1000) return `${formatNumberCompact(baseQty / 1000, 3)}kg`;
      return `${formatNumberCompact(baseQty, 2)}g`;
    case "volume":
      if (baseQty >= 1000) return `${formatNumberCompact(baseQty / 1000, 3)}L`;
      return `${formatNumberCompact(baseQty, 2)}ml`;
    case "length":
      if (baseQty >= 100) return `${formatNumberCompact(baseQty / 100, 2)}m`;
      return `${formatNumberCompact(baseQty, 2)}cm`;
    case "count":
      return `${formatNumberCompact(baseQty, 2)}${preferredCountUnit || "个"}`;
  }
}

export function loadUnitPriceStore(): UnitPriceStore | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(UNIT_PRICE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UnitPriceStore;
    if (
      !parsed ||
      !Array.isArray(parsed.groups) ||
      parsed.groups.length === 0
    ) {
      return null;
    }
    const validGroups = parsed.groups.filter(
      (g) =>
        g &&
        typeof g.id === "string" &&
        typeof g.name === "string" &&
        g.dimension in DIMENSIONS &&
        Array.isArray(g.items),
    );
    if (validGroups.length === 0) return null;
    const activeExists = validGroups.some((g) => g.id === parsed.activeGroupId);
    return {
      activeGroupId: activeExists ? parsed.activeGroupId : validGroups[0].id,
      groups: validGroups,
    };
  } catch {
    return null;
  }
}

export function saveUnitPriceStore(store: UnitPriceStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(UNIT_PRICE_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota / privacy mode errors
  }
}
