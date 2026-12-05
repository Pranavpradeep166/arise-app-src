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

export type Goal = 'muscle' | 'fatloss' | 'recomp' | 'strength';
/** Where the extra volume goes. 'both' is V-taper plus glutes; 'balanced' spreads it evenly. */
export type Focus = 'upper' | 'lower' | 'both' | 'balanced';
export type Days = 3 | 4 | 5 | 6;

export type Profile = {
  name: string;
  sex: Sex;
  age: number;
  heightCm: number;
  weightKg: number;
  equipment: Equipment;
  goal: Goal;
  focus: Focus;
  days: Days; // lifting days a week
  startDate: string; // YYYY-MM-DD
};

/** Saves from before goals existed were all a 6-day lean bulk with V-taper and glute focus. */
export const PROFILE_DEFAULTS: Pick<Profile, 'goal' | 'focus' | 'days'> = { goal: 'muscle', focus: 'both', days: 6 };

export const GOAL_INFO: Record<Goal, { label: string; sub: string }> = {
  muscle: { label: 'Build muscle', sub: 'Lean bulk: a small surplus to grow' },
  fatloss: { label: 'Lose fat', sub: 'A deficit, while lifting keeps your muscle' },
  recomp: { label: 'Recomp', sub: 'Lose fat and build muscle, near maintenance' },
  strength: { label: 'Get stronger', sub: 'Heavier main lifts, a small surplus' },
};

export const FOCUS_INFO: Record<Focus, { label: string; sub: string }> = {
  upper: { label: 'V-taper', sub: 'Extra shoulders and back width' },
  lower: { label: 'Glutes & legs', sub: 'Extra glute and lower-body work' },
  both: { label: 'V-taper + glutes', sub: 'Extra shoulders, back and glutes' },
  balanced: { label: 'Balanced', sub: 'Even work for the whole body' },
};

/** A sensible starting choice; the user always picks. Underweight → build, overweight → lose fat. */
export function suggestedGoal(p: Pick<Profile, 'heightCm' | 'weightKg'>): Goal {
  const b = bmi(p);
  return b < 18.5 ? 'muscle' : b >= 25 ? 'fatloss' : 'recomp';
}

export function classFor(p: Pick<Profile, 'goal' | 'focus'>) {
  if (p.focus === 'upper' || p.focus === 'both') return 'V-Taper Builder';
  if (p.focus === 'lower') return 'Glute Builder';
  return { muscle: 'Mass Hunter', fatloss: 'Lean Hunter', recomp: 'Recomp Hunter', strength: 'Strength Hunter' }[p.goal];
}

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
export const rankInfo = (rank: Rank) => RANKS.find((r) => r.rank === rank)!;
export const nextRank = (level: number) => [...RANKS].reverse().find((r) => r.minLevel > level);

/** Displayed stat value: base 10, +1 per 40 stat-XP. */
export const statValue = (statXp: number) => 10 + Math.floor(statXp / 40);

// ---------- Body & nutrition ----------

export const bmi = (p: Pick<Profile, 'heightCm' | 'weightKg'>) => p.weightKg / (p.heightCm / 100) ** 2;

// Weekly bodyweight change to aim for, in % of bodyweight. Gain: ~0.25–0.5% (Iraki 2019).
// Fat loss: ~0.5–1% keeps most muscle when protein is high and lifting continues (Helms 2014; Garthe 2011).
export const PACE_PCT: Record<Goal, readonly [number, number]> = {
  muscle: [0.25, 0.5],
  strength: [0, 0.25],
  recomp: [-0.5, 0],
  fatloss: [-1, -0.5],
};

const ACTIVITY: Record<Days, number> = { 3: 1.4, 4: 1.45, 5: 1.5, 6: 1.55 };

export function nutritionTargets(p: Profile, kcalAdjust = 0) {
  // Mifflin-St Jeor BMR (the only place sex changes the plan), times activity from lifting days.
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161);
  const maintenance = bmr * ACTIVITY[p.days];
  const under = bmi(p) < 18.5;
  // No deficit for an underweight body: fat loss and recomp hold maintenance instead.
  const blocked = under && (p.goal === 'fatloss' || p.goal === 'recomp');
  const m = maintenance;
  const change = blocked ? 0 : p.goal === 'muscle' ? (under ? 450 : 300) : p.goal === 'strength' ? (under ? 300 : 150) : p.goal === 'recomp' ? -0.1 * m : -0.2 * m;
  const floor = p.sex === 'male' ? 1500 : 1200; // never prescribe below a safe minimum
  const calories = Math.max(floor, Math.round((m + change) / 50) * 50) + kcalAdjust;
  // Protein: ~1.6–2.2 g/kg; the top end while dieting. Above BMI 27, dose from a BMI-25 reference weight.
  const refKg = bmi(p) > 27 ? 25 * (p.heightCm / 100) ** 2 : p.weightKg;
  const perKg = p.goal === 'fatloss' || p.goal === 'recomp' ? 2.2 : p.goal === 'strength' ? 1.8 : 2.0;
  const [lo, hi] = blocked ? [0, 0.25] : PACE_PCT[p.goal];
  const kg = (pct: number) => Math.round(p.weightKg * pct) / 100;
  return {
    calories,
    maintenance: Math.round(maintenance / 50) * 50,
    proteinG: Math.round(refKg * perKg),
    waterL: Math.round(p.weightKg * 0.04 * 10) / 10,
    /** Target weekly change in kg, low to high (negative = losing). */
    paceKg: [kg(lo), kg(hi)] as const,
    pacePct: [lo, hi] as const,
    /** True when the chosen goal asked for a deficit but the body is underweight, so the System held maintenance. */
    deficitBlocked: blocked,
  };
}

/** "+0.17 to +0.34 kg", "−0.34 to −0.68 kg" or "0 to −0.34 kg": the smaller change first. */
export function formatPace([lo, hi]: readonly [number, number]) {
  const f = (n: number) => (n === 0 ? '0' : `${n > 0 ? '+' : '−'}${Math.abs(n).toFixed(2)}`);
  return hi <= 0 ? `${f(hi)} to ${f(lo)} kg` : `${f(lo)} to ${f(hi)} kg`;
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
