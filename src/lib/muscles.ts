// Muscle points: every completed exercise scores the muscles it trains, so each body part levels up on
// its own. Points come from hard sets (10 a set), split across the muscles named in the exercise's focus.
// The weekly set count is the useful part: about 10–20 hard sets a week per muscle builds it well
// (Schoenfeld 2017; Pelland 2024). Pure logic, no React Native, so it runs in the tests.
import { addDays } from './game';
import { exerciseCatalog } from './program';
import { parseScheme } from './progress';

export type Muscle = 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'core' | 'glutes' | 'quads' | 'hamstrings' | 'calves';

export const MUSCLES: { key: Muscle; name: string }[] = [
  { key: 'chest', name: 'Chest' },
  { key: 'back', name: 'Back & Lats' },
  { key: 'shoulders', name: 'Shoulders' },
  { key: 'biceps', name: 'Biceps' },
  { key: 'triceps', name: 'Triceps' },
  { key: 'core', name: 'Core' },
  { key: 'glutes', name: 'Glutes' },
  { key: 'quads', name: 'Quads' },
  { key: 'hamstrings', name: 'Hamstrings' },
  { key: 'calves', name: 'Calves' },
];

export const POINTS_PER_SET = 10;
/** Weekly hard sets that build a muscle well. */
export const WEEKLY_SETS = { low: 10, high: 20 };

/** "Glutes & quads" -> glutes 1, quads 0.6. The first named muscle is the main one. */
export function musclesOf(focus: string): Partial<Record<Muscle, number>> {
  const out: Partial<Record<Muscle, number>> = {};
  focus
    .toLowerCase()
    .split('&')
    .forEach((part, i) => {
      const w = i === 0 ? 1 : 0.6;
      const m: Muscle | null = /chest/.test(part)
        ? 'chest'
        : /lat|upper back|back/.test(part)
          ? 'back'
          : /delt|shoulder/.test(part)
            ? 'shoulders'
            : /bicep/.test(part)
              ? 'biceps'
              : /tricep/.test(part)
                ? 'triceps'
                : /glute/.test(part)
                  ? 'glutes'
                  : /quad|adductor/.test(part)
                    ? 'quads'
                    : /hamstring/.test(part)
                      ? 'hamstrings'
                      : /calf|calves/.test(part)
                        ? 'calves'
                        : /core|abs/.test(part)
                          ? 'core'
                          : null;
      if (m) out[m] = Math.max(out[m] ?? 0, w);
    });
  return out;
}

/** Bodyweight extras by name: push-ups, squats, planks and so on, from habits and emergency quests. */
export function musclesOfTask(title: string): Partial<Record<Muscle, number>> {
  const t = title.toLowerCase();
  if (/push-up/.test(t)) return { chest: 1, triceps: 0.6, shoulders: 0.4 };
  if (/squat|wall sit/.test(t)) return { quads: 1, glutes: 0.6 };
  if (/lunge/.test(t)) return { glutes: 1, quads: 0.8 };
  if (/plank/.test(t)) return { core: 1 };
  if (/burpee/.test(t)) return { quads: 0.6, chest: 0.6, core: 0.6 };
  if (/hang/.test(t)) return { back: 1, biceps: 0.4 };
  return {};
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
let CATALOG: Map<string, { focus: string; sets: number }> | null = null;
const catalog = () =>
  (CATALOG ??= new Map(exerciseCatalog().map((e) => [`ex-${slug(e.title)}`, { focus: e.focus, sets: parseScheme(e.detail).sets }])));

export type MuscleInput = {
  done: Record<string, string[]>;
  lifts: Record<string, { date: string; sets: unknown[] }[]>;
  /** Extra tasks done on a day (ticked push-up habit, cleared emergency quest), by title. */
  extras: { date: string; title: string }[];
  today: string;
};

export type MuscleScore = { key: Muscle; name: string; points: number; level: number; into: number; need: number; weekSets: number };

/** Level from points: 100 for level 2, then each level needs 100 more than the last (100, 200, 300…). */
export function muscleLevel(points: number) {
  let level = 1;
  let left = points;
  while (left >= level * 100) {
    left -= level * 100;
    level++;
  }
  return { level, into: left, need: level * 100 };
}

export function muscleScores(i: MuscleInput): MuscleScore[] {
  const pts = {} as Record<Muscle, number>;
  const week = {} as Record<Muscle, number>;
  for (const { key } of MUSCLES) pts[key] = week[key] = 0;
  const weekFrom = addDays(i.today, -6);
  const add = (date: string, map: Partial<Record<Muscle, number>>, sets: number) => {
    for (const [m, w] of Object.entries(map) as [Muscle, number][]) {
      pts[m] += sets * w * POINTS_PER_SET;
      if (date >= weekFrom && date <= i.today) week[m] += sets * w;
    }
  };
  for (const [date, ids] of Object.entries(i.done)) {
    for (const id of ids) {
      const ex = catalog().get(id);
      if (!ex) continue;
      // Logged sets count as they were done; otherwise the planned number of sets.
      const logged = i.lifts[id]?.find((s) => s.date === date)?.sets.length;
      add(date, musclesOf(ex.focus), logged || ex.sets);
    }
  }
  for (const x of i.extras) add(x.date, musclesOfTask(x.title), 2); // a bodyweight task counts as 2 sets
  return MUSCLES.map(({ key, name }) => ({
    key,
    name,
    points: Math.round(pts[key]),
    ...muscleLevel(Math.round(pts[key])),
    weekSets: Math.round(week[key] * 10) / 10,
  }));
}
