// Daily quest generator — a V-taper focused lean-bulk program.
// Rule-based for v1; later the AI "System" will personalise these.

import { Mode, Prescription, TrainingSlot, adaptExercise } from './adaptive';
import { Equipment, Profile, Stat, addDays, nutritionTargets, parseDay } from './game';

export type QuestKind = 'training' | 'nutrition' | 'recovery' | 'mind' | 'penalty';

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
  dayName: string; // "Push A"
  subtitle: string;
  isTraining: boolean;
  slot: TrainingSlot | null;
  mode: Mode;
  note: string; // why the System changed today's plan ('' if it didn't)
  quests: Quest[];
};

type Ex = [title: string, detail: string, focus: string];

// Push / Pull / Legs, twice a week, Monday to Saturday. Built for a V-taper and a stronger lower body:
// extra side-delt work on push days, lat width on pull days, glute-first leg days.
// Volume lands around 12–20 hard sets per muscle a week (more for side delts, lats and glutes),
// mostly 6–15 reps taken to 1–3 reps short of failure, which is where the hypertrophy evidence points.
const PROGRAM: Record<Equipment, Record<TrainingSlot, Ex[]>> = {
  gym: {
    pushA: [
      ['Incline Dumbbell Press', '3 × 6–10 · 2s lowering', 'Upper chest'],
      ['Seated Dumbbell Shoulder Press', '3 × 8–10', 'Front delts'],
      ['Dumbbell Lateral Raise', '4 × 12–20 · light, strict', 'Side delts'],
      ['Machine Chest Press', '2 × 8–12', 'Chest'],
      ['Cable Lateral Raise', '3 × 12–15 · each arm', 'Side delts'],
      ['Overhead Cable Triceps Extension', '3 × 10–15', 'Triceps'],
    ],
    pullA: [
      ['Pull-ups (assisted if needed)', '4 × 6–10 · full hang to chin over bar', 'Lats'],
      ['Wide-grip Lat Pulldown', '3 × 8–12 · drive elbows to hips', 'Lats'],
      ['Chest-supported Row', '3 × 8–12 · squeeze 1s', 'Upper back'],
      ['Straight-arm Pulldown', '2 × 12–15', 'Lats'],
      ['Face Pull', '3 × 15–20', 'Rear delts'],
      ['Incline Dumbbell Curl', '3 × 10–12', 'Biceps'],
    ],
    legsA: [
      ['Barbell Hip Thrust', '4 × 8–12 · 1s squeeze at the top', 'Glutes'],
      ['Romanian Deadlift', '3 × 8–10 · hips back, soft knees', 'Glutes & hamstrings'],
      ['Bulgarian Split Squat', '3 × 8–12 / leg · lean forward', 'Glutes'],
      ['Leg Press (feet high)', '3 × 10–15', 'Quads & glutes'],
      ['Cable Glute Kickback', '3 × 12–15 / leg', 'Glutes'],
      ['Standing Calf Raise', '3 × 10–15', 'Calves'],
    ],
    pushB: [
      ['Barbell Bench Press', '3 × 5–8', 'Chest'],
      ['Machine Shoulder Press', '3 × 8–12', 'Shoulders'],
      ['Lean-away Cable Lateral Raise', '4 × 12–15 · each arm', 'Side delts'],
      ['Low-to-high Cable Fly', '3 × 12–15', 'Upper chest'],
      ['Dumbbell Lateral Raise', '3 × 15–20 · last set to failure', 'Side delts'],
      ['Triceps Pushdown', '3 × 10–15', 'Triceps'],
    ],
    pullB: [
      ['Neutral-grip Lat Pulldown', '4 × 8–12', 'Lats'],
      ['Single-arm Dumbbell Row', '3 × 8–12 / arm · pull to the hip', 'Lats'],
      ['Wide-grip Seated Cable Row', '3 × 10–12', 'Upper back'],
      ['Kneeling Single-arm Cable Pulldown', '2 × 12–15 / arm', 'Lats'],
      ['Reverse Pec Deck', '3 × 15–20', 'Rear delts'],
      ['Hammer Curl', '3 × 10–12', 'Biceps'],
    ],
    legsB: [
      ['Back Squat', '3 × 6–10', 'Quads & glutes'],
      ['Hip Thrust (machine or barbell)', '3 × 10–15', 'Glutes'],
      ['45° Back Extension (glute bias)', '3 × 12–15 · round the upper back', 'Glutes'],
      ['Seated Leg Curl', '3 × 10–12', 'Hamstrings'],
      ['Hip Abduction Machine', '3 × 15–20 · lean forward', 'Upper glutes'],
      ['Seated Calf Raise', '3 × 12–15', 'Calves'],
    ],
  },
  home: {
    pushA: [
      ['Push-ups (feet elevated)', '4 × 8–20', 'Upper chest'],
      ['Pike Push-ups', '3 × 6–12', 'Shoulders'],
      ['Lateral Raise (bottles/backpack)', '4 × 15–25', 'Side delts'],
      ['Lean-away Lateral Raise (door frame)', '3 × 12–20 · each arm', 'Side delts'],
      ['Bench Dips (chair)', '3 × 10–15', 'Triceps'],
    ],
    pullA: [
      ['Pull-ups / Negatives', '4 × 5–10 · 4s lowering on negatives', 'Lats'],
      ['Inverted Row (table/bar)', '3 × 8–15', 'Upper back'],
      ['Towel Row (door)', '3 × 10–15', 'Lats'],
      ['Prone Y-T-W Raise', '3 × 10 each', 'Rear delts'],
      ['Backpack Curl', '3 × 10–15', 'Biceps'],
    ],
    legsA: [
      ['Single-leg Hip Thrust (couch)', '4 × 10–15 / leg', 'Glutes'],
      ['Bulgarian Split Squat', '3 × 10–15 / leg · lean forward', 'Glutes'],
      ['Single-leg RDL (backpack)', '3 × 10–12 / leg', 'Glutes & hamstrings'],
      ['Frog Pump', '3 × 20–30', 'Glutes'],
      ['Single-leg Calf Raise', '3 × 12–20 / leg', 'Calves'],
    ],
    pushB: [
      ['Deficit Push-ups (books)', '3 × 8–15', 'Chest'],
      ['Decline Pike Push-ups', '3 × 6–10', 'Shoulders'],
      ['Lateral Raise (bottles/backpack)', '4 × 15–25', 'Side delts'],
      ['Diamond Push-ups', '3 × 8–15', 'Triceps'],
    ],
    pullB: [
      ['Chin-ups', '4 × 5–10', 'Lats & biceps'],
      ['Wide Inverted Row', '3 × 8–15', 'Upper back'],
      ['Single-arm Backpack Row', '3 × 10–15 / arm', 'Lats'],
      ['Reverse Snow Angels', '3 × 12–15', 'Rear delts'],
      ['Backpack Hammer Curl', '3 × 10–15', 'Biceps'],
    ],
    legsB: [
      ['Backpack Squat (pause)', '3 × 12–20', 'Quads & glutes'],
      ['Glute Bridge (backpack)', '3 × 12–20', 'Glutes'],
      ['Deficit Reverse Lunge', '3 × 10–12 / leg', 'Glutes'],
      ['Nordic Curl (negatives)', '3 × 4–6', 'Hamstrings'],
      ['Side-lying Hip Abduction', '3 × 15–25 / leg', 'Upper glutes'],
      ['Calf Raise (stairs)', '3 × 15–20', 'Calves'],
    ],
  },
};

type Done = Record<string, string[]>;

/** The rolling order. A missed day doesn't skip a workout: the next training day runs it instead. */
export const QUEUE: TrainingSlot[] = ['pushA', 'pullA', 'legsA', 'pushB', 'pullB', 'legsB'];

export const SLOT_INFO: Record<TrainingSlot, { name: string; sub: string }> = {
  pushA: { name: 'Push A', sub: 'Shoulder width — side delts & upper chest' },
  pullA: { name: 'Pull A', sub: 'Lat width — pull-ups & pulldowns' },
  legsA: { name: 'Legs A', sub: 'Glutes — hip thrust & hinge' },
  pushB: { name: 'Push B', sub: 'Press strength & side delts' },
  pullB: { name: 'Pull B', sub: 'Back thickness & rear delts' },
  legsB: { name: 'Legs B', sub: 'Glutes & quads — squat pattern' },
};

/** Sunday is always rest: the gym is closed. Every other day is a training day. */
export const isTrainingDay = (key: string) => parseDay(key).getDay() !== 0;

const trainedOn = (done: Done, key: string) => (done[key] ?? []).some((id) => id.startsWith('ex-'));

/** Sessions trained from `since` up to, not including, `key`. */
function sessionsBefore(key: string, done: Done, since: string) {
  let n = 0;
  for (const k of Object.keys(done)) if (k >= since && k < key && trainedOn(done, k)) n++;
  return n;
}

/** Which workout a day holds (null on Sunday): the next one in the queue after every session trained so far. */
export function slotOf(key: string, done: Done, since: string): TrainingSlot | null {
  if (!isTrainingDay(key)) return null;
  return QUEUE[sessionsBefore(key, done, since) % QUEUE.length];
}

/**
 * Like slotOf, but for a day after today it assumes every training day from today on gets done,
 * so the week ahead shows the order the queue will actually run in.
 */
export function projectedSlot(key: string, today: string, done: Done, since: string): TrainingSlot | null {
  if (key <= today) return slotOf(key, done, since);
  if (!isTrainingDay(key)) return null;
  let n = sessionsBefore(today, done, since);
  for (let k = today; k < key; k = addDays(k, 1)) if (isTrainingDay(k)) n++;
  return QUEUE[n % QUEUE.length];
}

/** Weekdays with a workout, for reminders. jsDay: 0 = Sunday. */
export const trainingDays = () => [1, 2, 3, 4, 5, 6].map((jsDay) => ({ jsDay }));

export const trainingCount = (equipment: Equipment, slot: TrainingSlot) => PROGRAM[equipment][slot].length;

/** Quests that count toward clearing the day. Mind quests are a bonus: they earn INT but never break a streak. */
export const required = (qs: Quest[]) => qs.filter((q) => q.kind !== 'mind');

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function planForDay(
  profile: Profile,
  key: string,
  missedYesterday: boolean,
  adapt: { slot: TrainingSlot | null; prescription?: Prescription; kcalAdjust?: number; mind?: Quest[] },
): DayPlan {
  const kcalAdjust = adapt.kcalAdjust ?? 0;
  const t = nutritionTargets(profile, kcalAdjust);
  const rx = adapt.prescription ?? { mode: 'base' as Mode, why: '' };
  const slot = isTrainingDay(key) ? adapt.slot : null;
  const isTraining = !!slot;
  const quests: Quest[] = [];

  if (!slot) {
    quests.push(
      { id: 'walk', kind: 'recovery', title: 'Light Walk', detail: '20–30 min outside · easy pace', stat: 'AGI', xp: 15 },
      { id: 'mobility', kind: 'recovery', title: 'Mobility Flow', detail: '10 min · hips, thoracic spine, shoulders', stat: 'AGI', xp: 15 },
    );
  } else {
    // Legs days build AGI (lower-body power); push and pull build STR.
    const stat: Stat = slot.startsWith('legs') ? 'AGI' : 'STR';
    PROGRAM[profile.equipment][slot].forEach(([title, base, focus]) => {
      const { detail, cue } = adaptExercise(base, rx.mode, profile.equipment === 'home');
      quests.push({ id: `ex-${slug(title)}`, kind: 'training', title, detail, focus, cue, stat, xp: 15 });
    });
  }

  if (adapt.mind) quests.push(...adapt.mind);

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
    dayName: slot ? SLOT_INFO[slot].name : 'Rest Day',
    subtitle: slot ? SLOT_INFO[slot].sub : 'Gym closed · eat, sleep, grow',
    isTraining,
    slot,
    mode: isTraining ? rx.mode : 'base',
    note: isTraining ? rx.why : '',
    quests,
  };
}
