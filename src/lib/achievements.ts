// Achievements earned from data the app already keeps. Pure; recomputed on render.
import { weekStart } from './checkin';
import { addDays, levelFromXp } from './game';
import { FOCUS_TOTAL } from './skills';

export type Achievement = { id: string; title: string; desc: string; unlocked: boolean; progress: string; tier: 'bronze' | 'violet' | 'gold' };

type Input = {
  xp: number;
  cleared: string[];
  done: Record<string, string[]>;
  weights: { date: string }[];
  feel: Record<string, string>;
};

/** Longest run of consecutive cleared days. */
export function longestStreak(cleared: string[]) {
  const set = new Set(cleared);
  let best = 0;
  for (const d of set) {
    if (set.has(addDays(d, -1))) continue; // only start counting at the first day of a run
    let n = 1;
    while (set.has(addDays(d, n))) n++;
    best = Math.max(best, n);
  }
  return best;
}

const count = (n: number, goal: number) => `${Math.min(n, goal)} / ${goal}`;

export function achievements(i: Input): Achievement[] {
  const quests = Object.values(i.done).reduce((a, ids) => a + ids.length, 0);
  const trainingDays = Object.values(i.done).filter((ids) => ids.some((id) => id.startsWith('ex-'))).length;
  const streak = longestStreak(i.cleared);
  const level = levelFromXp(i.xp).level;
  const weighWeeks = new Set(i.weights.map((w) => weekStart(w.date))).size;
  const rated = Object.keys(i.feel).length;
  const days = (id: string) => Object.values(i.done).filter((ids) => ids.includes(id)).length;
  const focus = days('int-focus');
  const dsa = days('int-dsa');
  const builds = days('int-milestone');
  return [
    { id: 'first-clear', title: 'Gate Opened', desc: 'Clear every quest in a day', unlocked: i.cleared.length >= 1, progress: count(i.cleared.length, 1), tier: 'bronze' },
    { id: 'iron-week', title: 'Iron Week', desc: 'A 7-day clear streak', unlocked: streak >= 7, progress: count(streak, 7), tier: 'violet' },
    { id: 'centurion', title: 'Centurion', desc: 'Complete 100 quests', unlocked: quests >= 100, progress: count(quests, 100), tier: 'violet' },
    { id: 'forged', title: 'Forged', desc: 'Train on 12 days', unlocked: trainingDays >= 12, progress: count(trainingDays, 12), tier: 'bronze' },
    { id: 'honest-scale', title: 'Honest Scale', desc: 'Weigh in across 4 weeks', unlocked: weighWeeks >= 4, progress: count(weighWeeks, 4), tier: 'bronze' },
    { id: 'self-aware', title: 'Self-Aware', desc: 'Rate 10 workouts', unlocked: rated >= 10, progress: count(rated, 10), tier: 'bronze' },
    { id: 'scholar', title: 'Scholar', desc: 'Finish 10 focus blocks', unlocked: focus >= 10, progress: count(focus, 10), tier: 'bronze' },
    { id: 'algorithmist', title: 'Algorithmist', desc: 'Solve problems on 30 days', unlocked: dsa >= 30, progress: count(dsa, 30), tier: 'violet' },
    { id: 'shipper', title: 'Shipper', desc: 'Complete 4 milestone builds', unlocked: builds >= 4, progress: count(builds, 4), tier: 'violet' },
    { id: 'full-stack', title: 'Full-Stack Sage', desc: 'Finish every focus block on the path', unlocked: focus >= FOCUS_TOTAL, progress: count(focus, FOCUS_TOTAL), tier: 'gold' },
    { id: 'rank-d', title: 'Ascendant', desc: 'Reach level 10 (Rank D)', unlocked: level >= 10, progress: count(level, 10), tier: 'gold' },
  ];
}
