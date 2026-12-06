// Emergency Quests: a surprise task on about three days a week that pays double XP. Each one opens at a
// random time in the late morning and stays open for 90 minutes, so it never lands during sleep or the
// 2:30–11:30 PM work shift. Picked from the date and this phone's id, so it's the same on every reload but
// can't be predicted from the app. Pure logic, no React Native, so it runs in the tests.
import type { Stat } from './game';
import type { Quest } from './quests';

/** Earliest opening and latest close, in minutes after midnight (local time). */
export const EMERGENCY_FROM = 8 * 60 + 30; // 8:30 AM, after waking and breakfast
export const EMERGENCY_UNTIL = 13 * 60 + 45; // 1:45 PM, when you get ready for work
export const EMERGENCY_MINUTES = 90;
/** Share of days that get one. */
export const EMERGENCY_CHANCE = 3 / 7;

type Task = { title: string; detail: string; stat: Stat; base: number };

const TASKS: Task[] = [
  { title: '50 push-ups', detail: 'Any number of sets. Full range, chest to a fist off the floor', stat: 'STR', base: 20 },
  { title: '100 bodyweight squats', detail: 'Break them up however you like. Thighs to parallel', stat: 'STR', base: 20 },
  { title: 'Plank 3 × 1 minute', detail: 'Rest 30 seconds between. Squeeze glutes, ribs down', stat: 'VIT', base: 15 },
  { title: '20 burpees', detail: 'Steady pace beats fast and sloppy', stat: 'AGI', base: 20 },
  { title: 'Wall sit 3 × 45 seconds', detail: 'Rest 30 seconds between. Knees over ankles', stat: 'STR', base: 15 },
  { title: '15-minute brisk walk outside', detail: 'Phone in your pocket. Sunlight counts double', stat: 'VIT', base: 15 },
  { title: 'Solve one extra DSA problem', detail: 'Easy or medium. Say the time and space cost out loud at the end', stat: 'INT', base: 20 },
  { title: 'Explain one concept out loud', detail: '5 minutes, no notes: a React hook, the event loop, or an index. Record it if you can', stat: 'INT', base: 15 },
  { title: '30 lunges each leg', detail: 'Bodyweight. Slow on the way down', stat: 'STR', base: 20 },
  { title: '2 minutes of dead hangs', detail: 'From a bar or door frame, in as many holds as you need', stat: 'STR', base: 15 },
];

/** 32-bit FNV-1a: a stable pseudo-random number from a string. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
const roll = (seed: string, salt: string) => hash(`${seed}|${salt}`) / 0x100000000;

export type Emergency = { quest: Quest; opens: number; closes: number; date: string };

/** Today's emergency quest, or null on a quiet day. `opens` and `closes` are minutes after midnight. */
export function emergencyFor(date: string, seed: string): Emergency | null {
  if (roll(seed, `${date}:on`) >= EMERGENCY_CHANCE) return null;
  const task = TASKS[Math.floor(roll(seed, `${date}:task`) * TASKS.length)];
  const latest = EMERGENCY_UNTIL - EMERGENCY_MINUTES;
  const opens = EMERGENCY_FROM + Math.floor((roll(seed, `${date}:time`) * (latest - EMERGENCY_FROM)) / 5) * 5;
  return {
    date,
    opens,
    closes: opens + EMERGENCY_MINUTES,
    quest: { id: `em-${date}`, kind: 'mind', title: task.title, detail: task.detail, stat: task.stat, xp: task.base * 2, focus: 'Emergency' },
  };
}

export type EmergencyState = 'hidden' | 'open' | 'expired';

/** Hidden before it opens (it's a surprise), open for 90 minutes, then expired. */
export function emergencyState(e: Emergency, minutesNow: number): EmergencyState {
  if (minutesNow < e.opens) return 'hidden';
  return minutesNow < e.closes ? 'open' : 'expired';
}

export const clock = (m: number) => {
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  return `${((h + 11) % 12) + 1}:${mm} ${h < 12 ? 'AM' : 'PM'}`;
};
