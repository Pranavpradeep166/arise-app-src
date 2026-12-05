// Motivation rules: the daily login chest, streak freezes, rank-up trials and lift records.
// Pure logic, no React Native, so it runs in the tests.
import { Mode } from './adaptive';
import { Rank, addDays, parseDay, rankFor } from './game';

// ---------- Daily login chest ----------

export type LoginState = { last: string | null; streak: number; best: number };
export const LOGIN_EMPTY: LoginState = { last: null, streak: 0, best: 0 };

export type ChestReward = { day: number; xp: number; title?: string; big: boolean };

const WEEK_TITLES: Record<number, string> = { 7: 'Early Riser', 14: 'Dawnbreaker', 21: 'Iron Habit', 28: 'Unbroken' };
const MONTH_TITLES: Record<number, string> = { 30: 'Vowkeeper', 60: 'Ironbound', 90: 'Dawn Sovereign' };

/** What the chest holds on login day `day` of a streak: small daily XP, bigger on every 7th and 30th day. */
export function chestReward(day: number): ChestReward {
  if (day % 30 === 0) return { day, xp: 300, title: MONTH_TITLES[day], big: true };
  if (day % 7 === 0) return { day, xp: 100, title: WEEK_TITLES[day], big: true };
  return { day, xp: 10 + 5 * ((day - 1) % 7), big: false }; // 10, 15 … 40, then back to 10
}

/** The chest for today, or null when it was already opened today. Missing a day restarts the login streak. */
export function openChest(st: LoginState, today: string): { state: LoginState; reward: ChestReward } | null {
  if (st.last === today) return null;
  const streak = st.last === addDays(today, -1) ? st.streak + 1 : 1;
  return { state: { last: today, streak, best: Math.max(st.best, streak) }, reward: chestReward(streak) };
}

// ---------- Streak freezes ----------

export type FreezeState = { count: number; week: string | null; used: string[] };
export const FREEZE_EMPTY: FreezeState = { count: 0, week: null, used: [] };
export const MAX_FREEZES = 2;

const mondayOf = (key: string) => addDays(key, -((parseDay(key).getDay() + 6) % 7));

/** One freeze each new week (from Monday), up to 2 banked. */
export function grantWeeklyFreeze(st: FreezeState, today: string): FreezeState {
  const week = mondayOf(today);
  if (st.week === week) return st;
  return { ...st, week, count: Math.min(MAX_FREEZES, st.count + 1) };
}

/**
 * Covers missed days since your last cleared day with freezes, so the streak survives. Only when there is a
 * streak to save, and only when there are enough freezes for the whole gap; otherwise nothing is spent.
 */
export function applyFreezes(st: FreezeState, cleared: Set<string>, today: string, startDate: string): FreezeState {
  const used = new Set(st.used);
  const gap: string[] = [];
  let d = addDays(today, -1);
  while (d >= startDate && !cleared.has(d) && !used.has(d)) {
    gap.push(d);
    if (gap.length > st.count) return st; // not enough to bridge it
    d = addDays(d, -1);
  }
  if (!gap.length || d < startDate) return st;
  return { ...st, count: st.count - gap.length, used: [...st.used, ...gap].sort().slice(-60) };
}

/** Consecutive cleared days ending today (or yesterday). Frozen days keep the chain going but don't add to it. */
export function streakWithFreezes(cleared: Set<string>, frozen: Set<string>, today: string, from = '') {
  let cursor = cleared.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (cursor >= from && (cleared.has(cursor) || frozen.has(cursor))) {
    if (cleared.has(cursor)) n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

// ---------- Rank-up trials ----------

export const RANK_ORDER: Rank[] = ['E', 'D', 'C', 'B', 'A', 'S'];
export type Trial = { to: Rank; name: string; task: string; kind: 'days' | 'streak' | 'prs'; goal: number };

export const TRIALS: Record<Exclude<Rank, 'E'>, Trial> = {
  D: { to: 'D', name: 'Trial of Habit', task: 'Clear 5 days of quests', kind: 'days', goal: 5 },
  C: { to: 'C', name: 'Trial of the Unbroken Week', task: 'Clear 7 days in a row', kind: 'streak', goal: 7 },
  B: { to: 'B', name: 'Trial of Iron', task: 'Set 3 personal records', kind: 'prs', goal: 3 },
  A: { to: 'A', name: 'Trial of the Long Road', task: 'Clear 14 days in a row', kind: 'streak', goal: 14 },
  S: { to: 'S', name: 'Trial of the Sovereign', task: 'Clear 30 days of quests', kind: 'days', goal: 30 },
};

export type RankState = { earned: Rank; trialSince: string | null };

export type TrialFacts = { cleared: Set<string>; frozen: Set<string>; prDates: string[]; today: string };

/** Progress toward a trial, counted from the day it opened. */
export function trialProgress(t: Trial, since: string, f: TrialFacts) {
  if (t.kind === 'days') return [...f.cleared].filter((d) => d >= since && d <= f.today).length;
  if (t.kind === 'prs') return f.prDates.filter((d) => d >= since).length;
  return streakWithFreezes(f.cleared, f.frozen, f.today, since);
}

/** The trial standing between you and the next rank, if your level has reached it. */
export function activeTrial(st: RankState, level: number): Trial | null {
  const i = RANK_ORDER.indexOf(st.earned);
  if (i >= RANK_ORDER.indexOf(rankFor(level).rank)) return null;
  return TRIALS[RANK_ORDER[i + 1] as Exclude<Rank, 'E'>];
}

/** Opens the next trial when your level reaches a new rank, and promotes you when it's cleared. */
export function stepRank(st: RankState, level: number, f: TrialFacts): { state: RankState; promoted: Rank | null } {
  const trial = activeTrial(st, level);
  if (!trial) return { state: st.trialSince ? { ...st, trialSince: null } : st, promoted: null };
  if (!st.trialSince) return { state: { ...st, trialSince: f.today }, promoted: null };
  if (trialProgress(trial, st.trialSince, f) < trial.goal) return { state: st, promoted: null };
  const next: RankState = { earned: trial.to, trialSince: null };
  // If your level is already past the next rank too, that trial opens today.
  return { state: activeTrial(next, level) ? { ...next, trialSince: f.today } : next, promoted: trial.to };
}

// ---------- Sets, reps and records ----------

export type SetLog = { kg: number; reps: number };
export type LiftSession = { date: string; sets: SetLog[] };
export type LiftLog = Record<string, LiftSession[]>; // quest id -> sessions, oldest first

/** Estimated one-rep max (Epley). With no weight (bodyweight moves) the score is reps. */
export const setScore = (s: SetLog) => (s.kg > 0 ? s.kg * (1 + s.reps / 30) : s.reps);
export const bestScore = (sets: SetLog[]) => sets.reduce((m, s) => (s.reps > 0 ? Math.max(m, setScore(s)) : m), 0);

/** A record beats every earlier session of the same lift. The first session sets the baseline. */
export function isRecord(earlier: LiftSession[], sets: SetLog[]) {
  if (!earlier.length) return false;
  const prev = Math.max(...earlier.map((x) => bestScore(x.sets)));
  return bestScore(sets) > prev + 1e-9;
}

/** "4 × 6–8 · rest 2 min" -> 4 sets, 6 to 8 reps. Falls back to 3 sets. */
export function parseScheme(detail: string): { sets: number; lo: number | null; hi: number | null } {
  const m = /^(\d+) × (\d+)(?:–(\d+))?/.exec(detail);
  if (!m) return { sets: 3, lo: null, hi: null };
  return { sets: Number(m[1]), lo: Number(m[2]), hi: Number(m[3] ?? m[2]) };
}

const round25 = (kg: number) => Math.round(kg / 2.5) * 2.5;

/** Today's targets from the last session and the System's mode: what "+1 rep" or "add weight" means in numbers. */
export function suggestSets(last: SetLog[] | undefined, detail: string, mode: Mode): { sets: SetLog[]; note: string } {
  const { sets: n, hi } = parseScheme(detail);
  if (!last?.length) return { sets: Array.from({ length: n }, () => ({ kg: 0, reps: 0 })), note: 'First log: pick a weight you can do with 1–3 reps left.' };
  const at = (i: number) => last[Math.min(i, last.length - 1)];
  const sets = Array.from({ length: n }, (_, i) => ({ ...at(i) }));
  const loaded = sets.some((s) => s.kg > 0);
  if (mode === 'push' && loaded) return { sets: sets.map((s) => ({ ...s, kg: round25(s.kg + 2.5) })), note: 'It felt easy last time: +2.5 kg.' };
  if (mode === 'progress') {
    const topped = hi != null && sets.every((s) => s.reps >= hi);
    if (topped && loaded) return { sets: sets.map((s) => ({ kg: round25(s.kg + 2.5), reps: Math.max(1, s.reps - 2) })), note: 'You hit the top of the range: +2.5 kg.' };
    const i = sets.findIndex((s) => hi == null || s.reps < hi);
    if (i >= 0) sets[i] = { ...sets[i], reps: sets[i].reps + 1 };
    return { sets, note: 'Beat last time by one rep.' };
  }
  if (mode === 'deload' || mode === 'comeback') return { sets, note: 'Same weights, fewer sets, leave reps in the tank.' };
  return { sets, note: 'Match last time.' };
}
