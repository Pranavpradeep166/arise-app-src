// Daily habits: small things ticked off once a day, each with its own streak. Separate from quests, so a
// missed habit never breaks the quest streak. Pure logic, no React Native, so it runs in the tests.
import { addDays } from './game';
import type { Stat } from './game';

export type HabitGroup = 'body' | 'mind' | 'discipline';
export type Habit = { id: string; title: string; group: HabitGroup };
export type HabitLog = Record<string, string[]>; // dayKey -> ticked habit ids

export const HABIT_XP = 5;
/** Extra XP for ticking every habit in a day. */
export const ALL_HABITS_BONUS = 20;
export const HABIT_STAT: Record<HabitGroup, Stat> = { body: 'VIT', mind: 'INT', discipline: 'DIS' };
export const HABIT_GROUPS: { key: HabitGroup; title: string }[] = [
  { key: 'body', title: 'Body' },
  { key: 'mind', title: 'Mind' },
  { key: 'discipline', title: 'Discipline' },
];

/** Added to everyone's list once (see withPushups), so it reaches saves made before it existed. */
export const PUSHUPS: Habit = { id: 'h-pushups', title: '30 push-ups, any sets', group: 'body' };

// Protein and water aren't here: the Fuel quests already track them, with targets from your weight.
export const DEFAULT_HABITS: Habit[] = [
  { id: 'h-sunlight', title: '10 min morning sunlight', group: 'body' },
  PUSHUPS,
  { id: 'h-no-outside-food', title: 'No outside food', group: 'body' },
  { id: 'h-no-sugar', title: 'No added sugar', group: 'body' },
  { id: 'h-sleep', title: 'Sleep 7.5+ hours', group: 'body' },
  { id: 'h-steps', title: 'Walk 8,000 steps', group: 'body' },
  { id: 'h-no-phone-wake', title: 'No phone for 30 min after waking', group: 'mind' },
  { id: 'h-no-screens-night', title: 'No screens after work', group: 'mind' },
  { id: 'h-reading', title: 'Read for 10 minutes', group: 'mind' },
  { id: 'h-plan', title: 'Plan tomorrow (2 min)', group: 'mind' },
  { id: 'h-no-scroll', title: 'No scrolling in study blocks', group: 'discipline' },
];

/** Days in a row this habit was ticked, ending today (or yesterday, so today isn't a break yet). */
export function habitStreak(log: HabitLog, id: string, today: string) {
  const has = (k: string) => (log[k] ?? []).includes(id);
  let d = has(today) ? today : addDays(today, -1);
  let n = 0;
  while (has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

/** XP change from ticking (or unticking) one habit, including the all-habits bonus. */
export function habitXp(ticked: string[], habits: Habit[], id: string) {
  const before = new Set(ticked);
  const after = new Set(ticked);
  if (after.has(id)) after.delete(id);
  else after.add(id);
  const all = (s: Set<string>) => habits.length > 0 && habits.every((h) => s.has(h.id));
  const bonus = (all(after) ? ALL_HABITS_BONUS : 0) - (all(before) ? ALL_HABITS_BONUS : 0);
  return { ticked: [...after], xp: (after.has(id) ? HABIT_XP : -HABIT_XP) + bonus, on: after.has(id) };
}

export function newHabit(title: string, group: HabitGroup, existing: Habit[]): Habit | null {
  const t = title.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!t) return null;
  const base = 'h-' + t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
  let id = base;
  for (let i = 2; existing.some((h) => h.id === id); i++) id = `${base}-${i}`;
  return { id, title: t, group };
}

/** Old saves (or damaged ones) get the default list. */
export function cleanHabits(raw: unknown): Habit[] {
  if (!Array.isArray(raw)) return DEFAULT_HABITS;
  return raw.filter(
    (h): h is Habit => !!h && typeof h.id === 'string' && typeof h.title === 'string' && ['body', 'mind', 'discipline'].includes(h.group),
  );
}

/** Version 2 of the list added push-ups. Older saves get them once; removing them later sticks. */
export const HABITS_VERSION = 2;
export function withPushups(habits: Habit[], version: number | undefined): Habit[] {
  if ((version ?? 1) >= 2 || habits.some((h) => h.id === PUSHUPS.id)) return habits;
  const at = habits.findIndex((h) => h.group !== 'body');
  return at < 0 ? [...habits, PUSHUPS] : [...habits.slice(0, at), PUSHUPS, ...habits.slice(at)];
}
