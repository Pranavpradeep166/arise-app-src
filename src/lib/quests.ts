// Daily quest generator — a V-taper focused lean-bulk program.
// Rule-based for v1; later the AI "System" will personalise these.

import { Mode, Prescription, TrainingSlot, adaptExercise } from './adaptive';
import { Equipment, Profile, Stat, nutritionTargets, parseDay } from './game';

export type QuestKind = 'training' | 'nutrition' | 'recovery' | 'penalty';

export type Quest = {
  id: string;
  kind: QuestKind;
  title: string;
  detail: string;
  stat: Stat;
  xp: number;
  focus?: string; // muscle focus label, e.g. "Lats"
  cue?: string; // adaptive coaching cue, e.g. "+1 rep over last time"
};

export type DayPlan = {
  dayName: string; // "Upper A — Width"
  subtitle: string;
  isTraining: boolean;
  slot: TrainingSlot | null;
  mode: Mode;
  note: string; // why the System changed today's plan ('' if it didn't)
  quests: Quest[];
};

type Ex = [title: string, detail: string, focus: string];

const PROGRAM: Record<Equipment, Record<'upperA' | 'lowerA' | 'upperB' | 'lowerB', Ex[]>> = {
  gym: {
    upperA: [
      ['Lat Pulldown (wide)', '4 × 8–10 · drive elbows to hips', 'Lats'],
      ['Incline Dumbbell Press', '3 × 8–10 · 2s lowering', 'Upper chest'],
      ['Seated Cable Row', '3 × 10–12 · squeeze 1s', 'Mid back'],
      ['Dumbbell Lateral Raise', '4 × 12–15 · light, strict', 'Side delts'],
      ['Face Pull', '3 × 15', 'Rear delts'],
      ['Incline Curl', '2 × 12', 'Biceps'],
    ],
    lowerA: [
      ['Back Squat', '4 × 6–8 · add weight weekly', 'Quads'],
      ['Romanian Deadlift', '3 × 8–10', 'Hamstrings'],
      ['Leg Press', '3 × 10–12', 'Quads'],
      ['Standing Calf Raise', '3 × 15', 'Calves'],
      ['Hanging Knee Raise', '3 × 12', 'Core'],
    ],
    upperB: [
      ['Pull-ups (assisted if needed)', '4 × 6–8 · full hang to chin over bar', 'Lats'],
      ['Seated Overhead Press', '3 × 6–8', 'Shoulders'],
      ['Flat Bench Press', '3 × 8', 'Chest'],
      ['Chest-supported Row', '3 × 10', 'Upper back'],
      ['Cable Lateral Raise', '4 × 15 · each arm', 'Side delts'],
      ['Triceps Pushdown', '2 × 12', 'Triceps'],
    ],
    lowerB: [
      ['Trap-bar / Conventional Deadlift', '3 × 5', 'Posterior chain'],
      ['Bulgarian Split Squat', '3 × 10 / leg', 'Quads & glutes'],
      ['Lying Leg Curl', '3 × 12', 'Hamstrings'],
      ['Seated Calf Raise', '3 × 15', 'Calves'],
      ['Plank', '3 × 45s', 'Core'],
    ],
  },
  home: {
    upperA: [
      ['Pull-ups / Negatives', '4 × max · 4s lowering on negatives', 'Lats'],
      ['Push-ups (feet elevated)', '4 × 10–20', 'Upper chest'],
      ['Inverted Row (table/bar)', '3 × 10–12', 'Mid back'],
      ['Lateral Raise (bottles/backpack)', '4 × 15–20', 'Side delts'],
      ['Pike Push-ups', '3 × 8–12', 'Shoulders'],
    ],
    lowerA: [
      ['Bulgarian Split Squat', '4 × 12 / leg', 'Quads'],
      ['Single-leg Glute Bridge', '3 × 12 / leg', 'Glutes'],
      ['Step-ups (chair)', '3 × 12 / leg', 'Quads'],
      ['Single-leg Calf Raise', '3 × 15 / leg', 'Calves'],
      ['Hollow Hold', '3 × 30s', 'Core'],
    ],
    upperB: [
      ['Chin-ups', '4 × max', 'Lats & biceps'],
      ['Decline Pike Push-ups', '3 × 8–10', 'Shoulders'],
      ['Diamond Push-ups', '3 × 10–15', 'Triceps'],
      ['Towel Row (door)', '3 × 12', 'Upper back'],
      ['Lateral Raise (bottles/backpack)', '4 × 15–20', 'Side delts'],
    ],
    lowerB: [
      ['Pistol Squat (to box)', '3 × 6–8 / leg', 'Quads'],
      ['Nordic Curl (negatives)', '3 × 5', 'Hamstrings'],
      ['Walking Lunges', '3 × 20 steps', 'Legs'],
      ['Calf Raise (stairs)', '3 × 20', 'Calves'],
      ['Plank', '3 × 45s', 'Core'],
    ],
  },
};

// Mon..Sun  (JS getDay: 0 = Sunday)
const WEEK: Record<number, { key: keyof (typeof PROGRAM)['gym'] | 'recovery' | 'rest'; name: string; sub: string }> = {
  1: { key: 'upperA', name: 'Upper A', sub: 'Width — lats & side delts' },
  2: { key: 'lowerA', name: 'Lower A', sub: 'Foundation — squat pattern' },
  3: { key: 'recovery', name: 'Active Recovery', sub: 'Walk, hang, mobilise' },
  4: { key: 'upperB', name: 'Upper B', sub: 'Frame — pull-ups & press' },
  5: { key: 'lowerB', name: 'Lower B', sub: 'Power — hinge pattern' },
  6: { key: 'recovery', name: 'Active Recovery', sub: 'Walk, hang, mobilise' },
  0: { key: 'rest', name: 'Rest Day', sub: 'Eat, sleep, grow' },
};

/** Which workout falls on a day, or null for recovery / rest days. */
export function slotOf(key: string): TrainingSlot | null {
  const k = WEEK[parseDay(key).getDay()].key;
  return k === 'recovery' || k === 'rest' ? null : k;
}

/** Weekdays with a workout, for reminders. jsDay: 0 = Sunday. */
export const trainingDays = () =>
  Object.entries(WEEK)
    .filter(([, v]) => v.key !== 'recovery' && v.key !== 'rest')
    .map(([d, v]) => ({ jsDay: Number(d), name: v.name }));

export const trainingCount = (equipment: Equipment, slot: TrainingSlot) => PROGRAM[equipment][slot].length;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function planForDay(
  profile: Profile,
  key: string,
  missedYesterday: boolean,
  adapt: { prescription?: Prescription; kcalAdjust?: number } = {},
): DayPlan {
  const date = parseDay(key);
  const slot = WEEK[date.getDay()];
  const kcalAdjust = adapt.kcalAdjust ?? 0;
  const t = nutritionTargets(profile, kcalAdjust);
  const rx = adapt.prescription ?? { mode: 'base' as Mode, why: '' };
  const isTraining = slot.key !== 'recovery' && slot.key !== 'rest';
  const quests: Quest[] = [];

  if (slot.key === 'recovery') {
    quests.push(
      { id: 'steps', kind: 'recovery', title: 'Walk 8,000 steps', detail: 'Easy pace — helps appetite and recovery', stat: 'AGI', xp: 20 },
      { id: 'hang', kind: 'recovery', title: 'Dead Hang', detail: '3 × 30–45s · decompresses spine, builds grip for pull-ups', stat: 'STR', xp: 15, focus: 'Lats' },
      { id: 'mobility', kind: 'recovery', title: 'Mobility Flow', detail: '10 min · thoracic, hips, shoulders (posture = wider look)', stat: 'AGI', xp: 15 },
    );
  } else if (slot.key === 'rest') {
    quests.push({ id: 'walk', kind: 'recovery', title: 'Light Walk', detail: '20 min outside', stat: 'AGI', xp: 15 });
  } else {
    PROGRAM[profile.equipment][slot.key].forEach(([title, base, focus]) => {
      const { detail, cue } = adaptExercise(base, rx.mode, profile.equipment === 'home');
      quests.push({ id: `ex-${slug(title)}`, kind: 'training', title, detail, focus, cue, stat: 'STR', xp: 15 });
    });
  }

  quests.push(
    { id: 'protein', kind: 'nutrition', title: `Protein ${t.proteinG} g`, detail: 'Spread over 4 meals · eggs, chicken, paneer, whey, dal', stat: 'DIS', xp: 25 },
    { id: 'calories', kind: 'nutrition', title: `Eat ${t.calories.toLocaleString()} kcal`, detail:
        kcalAdjust === 0
          ? `Lean-bulk surplus (maintenance ≈ ${t.maintenance.toLocaleString()})`
          : `Adjusted ${kcalAdjust > 0 ? '+' : ''}${kcalAdjust} kcal from your weight trend`,
      stat: 'DIS',
      xp: 25,
    },
    { id: 'water', kind: 'nutrition', title: `Water ${t.waterL} L`, detail: 'Keep a bottle on you', stat: 'VIT', xp: 10 },
    { id: 'sleep', kind: 'recovery', title: 'Sleep 8 hours', detail: 'Muscle is built while you sleep', stat: 'VIT', xp: 20 },
  );

  if (missedYesterday) {
    quests.unshift({
      id: 'penalty',
      kind: 'penalty',
      title: 'Penalty: extra 500 kcal meal + 50 push-ups',
      detail: 'You failed yesterday’s quest. Underweight hunters pay in food.',
      stat: 'DIS',
      xp: 30,
    });
  }

  return {
    dayName: slot.name,
    subtitle: slot.sub,
    isTraining,
    slot: isTraining ? (slot.key as TrainingSlot) : null,
    mode: isTraining ? rx.mode : 'base',
    note: isTraining ? rx.why : '',
    quests,
  };
}
