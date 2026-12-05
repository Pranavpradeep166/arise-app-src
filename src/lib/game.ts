// Pure game rules: levels, ranks, stats, nutrition targets. No UI, no storage.

export type Stat = 'STR' | 'AGI' | 'VIT' | 'DIS' | 'INT';
export const STATS: Stat[] = ['STR', 'AGI', 'VIT', 'DIS', 'INT'];
export const STAT_LABEL: Record<Stat, string> = {
  STR: 'Strength',
  AGI: 'Agility',
  VIT: 'Vitality',
  DIS: 'Discipline',
  INT: 'Intellect',
};

export type Sex = 'male' | 'female';
export type Equipment = 'gym' | 'home';

export type Profile = {
  name: string;
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  equipment: Equipment;
  startDate: string; // YYYY-MM-DD
};

/** XP needed to go from `level` to `level + 1`. Gentle early, steeper later. */
export const xpForNext = (level: number) => Math.round(100 + level * 40 + level * level * 2);

export function levelFromXp(totalXp: number) {
  let level = 1;
  let remaining = Math.max(0, totalXp);
  while (remaining >= xpForNext(level)) {
    remaining -= xpForNext(level);
    level++;
  }
  return { level, into: remaining, needed: xpForNext(level) };
}

export type Rank = 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
const RANKS: { rank: Rank; minLevel: number; title: string }[] = [
  { rank: 'S', minLevel: 70, title: 'Monarch' },
  { rank: 'A', minLevel: 50, title: 'Vanguard' },
  { rank: 'B', minLevel: 35, title: 'Warden' },
  { rank: 'C', minLevel: 20, title: 'Hunter' },
  { rank: 'D', minLevel: 10, title: 'Initiate' },
  { rank: 'E', minLevel: 1, title: 'Awakened' },
];
export const rankFor = (level: number) => RANKS.find((r) => level >= r.minLevel)!;
export const nextRank = (level: number) => [...RANKS].reverse().find((r) => r.minLevel > level);

/** Displayed stat value: base 10, +1 per 40 stat-XP. */
export const statValue = (statXp: number) => 10 + Math.floor(statXp / 40);

// ---------- Body & nutrition ----------

export const bmi = (p: Pick<Profile, 'heightCm' | 'weightKg'>) => p.weightKg / (p.heightCm / 100) ** 2;

export function nutritionTargets(p: Profile, kcalAdjust = 0) {
  // Mifflin-St Jeor BMR, moderate activity (lifting 4x/week), lean-bulk surplus.
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161);
  const maintenance = bmr * 1.55;
  const surplus = bmi(p) < 18.5 ? 450 : 300; // underweight → slightly bigger surplus
  return {
    calories: Math.round((maintenance + surplus) / 50) * 50 + kcalAdjust,
    maintenance: Math.round(maintenance / 50) * 50,
    proteinG: Math.round(p.weightKg * 2.0),
    waterL: Math.round(p.weightKg * 0.04 * 10) / 10,
    // Healthy lean-bulk pace: ~0.25–0.5% bodyweight per week
    weeklyGainKg: [Math.round(p.weightKg * 0.0025 * 100) / 100, Math.round(p.weightKg * 0.005 * 100) / 100] as const,
  };
}

// ---------- Dates ----------

export const dayKey = (d: Date = new Date()) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const addDays = (key: string, n: number) => {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
};

export const parseDay = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Consecutive cleared days ending today (or yesterday, if today isn't cleared yet). */
export function streak(cleared: Set<string>, today = dayKey()) {
  let cursor = cleared.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (cleared.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}
