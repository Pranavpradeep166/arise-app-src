// Titles you earn by doing the work (on top of the ones from the daily chest), and your job class, which
// follows the stat you've trained most. Pure logic, no React Native, so it runs in the tests.
import type { Stat } from './game';

export type FeatFacts = {
  legDays: number; // days you trained a Legs or Lower session
  dsaDays: number; // days you solved DSA problems
  designDone: number; // System design topics finished
  designTotal: number;
  bestHabitStreak: number; // longest current streak on any habit
  emergencies: number; // emergency quests cleared
  records: number; // personal records set
  bestStreak: number; // longest run of cleared days
};

export type Feat = { title: string; desc: string; goal: number; have: (f: FeatFacts) => number };

export const FEATS: Feat[] = [
  { title: 'Iron Body', desc: 'Train legs on 30 days', goal: 30, have: (f) => f.legDays },
  { title: 'Code Hunter', desc: 'Solve DSA problems on 50 days', goal: 50, have: (f) => f.dsaDays },
  { title: 'Architect', desc: 'Finish every System design topic', goal: 1, have: (f) => (f.designTotal > 0 && f.designDone >= f.designTotal ? 1 : 0) },
  { title: 'First Responder', desc: 'Clear 10 Emergency Quests', goal: 10, have: (f) => f.emergencies },
  { title: 'Record Breaker', desc: 'Set 10 personal records', goal: 10, have: (f) => f.records },
  { title: 'Habit Forged', desc: 'Keep one habit going for 30 days', goal: 30, have: (f) => f.bestHabitStreak },
  { title: 'Relentless', desc: 'Clear every quest 30 days in a row', goal: 30, have: (f) => f.bestStreak },
];

export const FEAT_TITLES = new Set(FEATS.map((f) => f.title));

/** Each feat with how far along you are. */
export const featProgress = (f: FeatFacts) => FEATS.map((x) => ({ ...x, n: Math.min(x.goal, x.have(f)), earned: x.have(f) >= x.goal }));

export const earnedFeats = (f: FeatFacts) => FEATS.filter((x) => x.have(f) >= x.goal).map((x) => x.title);

// ---------- Job classes ----------

export type JobClass = { name: string; about: string };

/** The class you unlock at level 10. Until then you're a Novice. */
export const CLASS_LEVEL = 10;

const SINGLE: Record<Stat, JobClass> = {
  STR: { name: 'Warrior', about: 'Strength is your weapon. You win by lifting heavier than last time.' },
  AGI: { name: 'Striker', about: 'Speed and conditioning. You outlast the fight.' },
  VIT: { name: 'Guardian', about: 'Recovery, sleep and fuel. You stay in the game when others burn out.' },
  DIS: { name: 'Monk', about: 'Discipline before motivation. You show up on the days you don’t feel like it.' },
  INT: { name: 'Sage', about: 'Knowledge compounds. You level your mind as hard as your body.' },
};

// When your top two stats are close, you get a hybrid class.
const HYBRID: Record<string, JobClass> = {
  'INT+STR': { name: 'Spellblade', about: 'Code by day, iron by night. You build your career and your body together.' },
  'DIS+STR': { name: 'Paladin', about: 'Strength held in check by discipline. Every rep is on plan.' },
  'STR+VIT': { name: 'Juggernaut', about: 'Heavy lifting backed by real recovery. Hard to stop.' },
  'DIS+INT': { name: 'Strategist', about: 'You plan the work and work the plan, in the gym and at the desk.' },
  'AGI+STR': { name: 'Duelist', about: 'Power and speed in balance.' },
  'INT+VIT': { name: 'Alchemist', about: 'You treat food, sleep and study as one system.' },
  'DIS+VIT': { name: 'Ascetic', about: 'Clean habits, every day, without fuss.' },
};

/** Your class from your stat XP: the top stat, or a hybrid when the top two are within 15% of each other. */
export function jobClass(statXp: Record<Stat, number>, level: number): JobClass & { stats: Stat[] } {
  const ranked = (Object.keys(statXp) as Stat[]).sort((a, b) => statXp[b] - statXp[a]);
  if (level < CLASS_LEVEL || statXp[ranked[0]] <= 0) {
    return { name: 'Novice', about: `Your class unlocks at level ${CLASS_LEVEL}, from the stat you train most.`, stats: [] };
  }
  const [a, b] = ranked;
  if (statXp[b] >= statXp[a] * 0.85) {
    const hybrid = HYBRID[[a, b].sort().join('+')];
    if (hybrid) return { ...hybrid, stats: [a, b] };
  }
  return { ...SINGLE[a], stats: [a] };
}
