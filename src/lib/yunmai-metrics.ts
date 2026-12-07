const DEVICE_IMPEDANCE_BASELINE = 500;
const IMPEDANCE_DIVISOR = 50;
const WATER_FACTOR = 0.726;
const MUSCLE_FACTOR = 0.67;
const BMR_FACTOR = 21.6;
const BMR_OFFSET = 370;
const BMI_PROTEIN_CENTER = 22;
const PROTEIN_BASE = 18;
const PROTEIN_LIMIT = 2.5;

const roundTo = (value: number, digits: number) => {
  const factor = 10 ** digits;
  return Math.floor(value * factor + 0.5) / factor;
};

const truncateTo = (value: number, digits: number) => {
  const factor = 10 ** digits;
  return Math.trunc(value * factor) / factor;
};

const sign = (value: number) => (value > 0 ? 1 : value < 0 ? -1 : 0);

const normalizeSexCode = (sex: string | number): 1 | 2 => {
  if (sex === 1 || sex === 2) return sex;
  const normalized = String(sex || "")
    .trim()
    .toLowerCase();
  if (["male", "man", "m", "男"].includes(normalized)) return 1;
  if (["female", "woman", "f", "女"].includes(normalized)) return 2;
  throw new Error("Unsupported sex value");
};

const normalizeAge = (age: number) => Math.trunc(Number(age) || 0);
const normalizeOptionalPositiveNumber = (value: number | null | undefined) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

export type YunmaiInput = {
  weightKg: number;
  impedance?: number | null;
  age: number;
  heightCm: number;
  sex: "male" | "female" | 1 | 2 | string;
};

export type YunmaiMetrics = {
  weightKg: number;
  impedance: number | null;
  age: number;
  heightCm: number;
  sex: YunmaiInput["sex"];
  fatPercent: number | null;
  bmi: number;
  musclePercent: number | null;
  waterPercent: number | null;
  proteinPercent: number;
  bmr: number | null;
  somaAge: number;
  fatMassKg: number | null;
  fatMassJin: number | null;
};

export class YunmaiMetricsCalculator {
  static getBmi(heightCm: number, weightKg: number) {
    const heightM = heightCm / 100;
    return roundTo(weightKg / (heightM * heightM), 1);
  }

  static getImpedanceAdjust(impedance: number) {
    const diff = impedance - DEVICE_IMPEDANCE_BASELINE;
    return sign(diff) * Math.pow(Math.abs(diff) / IMPEDANCE_DIVISOR, 1 / 3);
  }

  static getFatPercent(input: YunmaiInput) {
    const normalizedImpedance = normalizeOptionalPositiveNumber(input.impedance);
    if (!normalizedImpedance) return null;
    const sexCode = normalizeSexCode(input.sex);
    const normalizedAge = normalizeAge(input.age);
    const heightM = input.heightCm / 100;
    const base = (1.5 * input.weightKg) / (heightM * heightM) + 0.08 * normalizedAge;
    const impedanceAdjust = this.getImpedanceAdjust(normalizedImpedance);
    const sexOffset = sexCode === 1 ? 18.2 : 7.4;
    return truncateTo(base - sexOffset + impedanceAdjust, 1);
  }

  static getMusclePercent(fatPercent: number | null) {
    if (fatPercent == null) return null;
    return roundTo((100 - fatPercent) * MUSCLE_FACTOR, 1);
  }

  static getWaterPercent(fatPercent: number | null) {
    if (fatPercent == null) return null;
    return roundTo((100 - fatPercent) * WATER_FACTOR, 1);
  }

  static getProteinPercent(bmi: number) {
    const offset =
      bmi > BMI_PROTEIN_CENTER
        ? -Math.pow(bmi - BMI_PROTEIN_CENTER, 0.25)
        : Math.pow(BMI_PROTEIN_CENTER - bmi, 1 / 3);
    const boundedOffset = Math.max(-PROTEIN_LIMIT, Math.min(PROTEIN_LIMIT, offset));
    return roundTo(PROTEIN_BASE + boundedOffset, 2);
  }

  static getBmr(weightKg: number, fatPercent: number | null) {
    if (fatPercent == null) return null;
    return roundTo((1 - fatPercent / 100) * BMR_FACTOR * weightKg + BMR_OFFSET, 1);
  }

  static getSomaAge(age: number, bmi: number) {
    const normalizedAge = normalizeAge(age);
    let factor = 1;
    if (bmi > 40) {
      factor =
        (1 + (bmi - 30) / 100) *
        (1 + (bmi - 35) / 100) *
        (1 + (bmi - 40) / 100);
    } else if (bmi > 35) {
      factor = 1 + (bmi - 30) / 100;
    } else if (bmi > 30) {
      factor = (1 + (bmi - 30) / 100) * (1 + (bmi - 35) / 100);
    }

    const delta = bmi - 14;
    const root = delta < 0 ? -Math.sqrt(Math.abs(delta)) : Math.sqrt(delta);
    return Math.trunc((normalizedAge + root) * factor);
  }

  static getFatMassKg(weightKg: number, fatPercent: number | null) {
    if (fatPercent == null) return null;
    return roundTo((weightKg * fatPercent) / 100, 2);
  }

  static getFatMassJin(weightKg: number, fatPercent: number | null) {
    const fatMassKg = this.getFatMassKg(weightKg, fatPercent);
    return fatMassKg == null ? null : roundTo(fatMassKg * 2, 1);
  }

  static calculate(input: YunmaiInput): YunmaiMetrics {
    const normalizedAge = normalizeAge(input.age);
    const bmi = this.getBmi(input.heightCm, input.weightKg);
    const fatPercent = this.getFatPercent({ ...input, age: normalizedAge });
    return {
      weightKg: input.weightKg,
      impedance: normalizeOptionalPositiveNumber(input.impedance),
      age: normalizedAge,
      heightCm: input.heightCm,
      sex: input.sex,
      fatPercent,
      bmi,
      musclePercent: this.getMusclePercent(fatPercent),
      waterPercent: this.getWaterPercent(fatPercent),
      proteinPercent: this.getProteinPercent(bmi),
      bmr: this.getBmr(input.weightKg, fatPercent),
      somaAge: this.getSomaAge(normalizedAge, bmi),
      fatMassKg: this.getFatMassKg(input.weightKg, fatPercent),
      fatMassJin: this.getFatMassJin(input.weightKg, fatPercent),
    };
  }
}

export const calculateYunmaiMetrics = (input: YunmaiInput) =>
  YunmaiMetricsCalculator.calculate(input);
