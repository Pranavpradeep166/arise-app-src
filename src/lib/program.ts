// The training program, built from the user's choices: days a week picks the split, focus picks
// where the extra volume goes, and goal changes the main lifts and adds steps or cardio.
//
// Evidence, kept conservative:
// - Training each muscle about twice a week, ~10–20 hard sets a week, mostly 6–15 reps taken to 1–3 reps
//   short of failure, builds muscle well (Schoenfeld 2016, 2017; Pelland 2024). Men and women respond
//   alike in relative terms (Roberts 2020), so sex only changes calorie math, never the plan.
// - Strength favours heavier sets of ~3–6 reps on the main lifts (Schoenfeld 2017; Lopez 2021).
// - In a deficit, keep lifting with the same intensity to keep muscle (Helms 2014; Murphy 2022), and add
//   daily steps rather than more hard sessions.

import { TrainingSlot } from './adaptive';
import { Days, Equipment, Focus, Goal, parseDay } from './game';

/** Extra work tagged 'vt' (V-taper) or 'gl' (glutes). Without that focus it becomes `alt`, or is dropped. */
type Tag = 'vt' | 'gl';
type Ex = [title: string, detail: string, focus: string, tag?: Tag, alt?: [string, string, string] | null];

export type Exercise = { title: string; detail: string; focus: string };

// ---------- Push / Pull / Legs (6 days) ----------
// Written as the V-taper + glutes program; other focuses swap the tagged extras.

const GYM: Record<TrainingSlot, Ex[]> = {
  pushA: [
    ['Incline Dumbbell Press', '3 × 6–10 · 2s lowering', 'Upper chest'],
    ['Seated Dumbbell Shoulder Press', '3 × 8–10', 'Front delts'],
    ['Dumbbell Lateral Raise', '4 × 12–20 · light, strict', 'Side delts'],
    ['Machine Chest Press', '2 × 8–12', 'Chest'],
    ['Cable Lateral Raise', '3 × 12–15 · each arm', 'Side delts', 'vt', ['Cable Chest Fly', '3 × 12–15', 'Chest']],
    ['Overhead Cable Triceps Extension', '3 × 10–15', 'Triceps'],
  ],
  pullA: [
    ['Pull-ups (assisted if needed)', '4 × 6–10 · full hang to chin over bar', 'Lats'],
    ['Wide-grip Lat Pulldown', '3 × 8–12 · drive elbows to hips', 'Lats'],
    ['Chest-supported Row', '3 × 8–12 · squeeze 1s', 'Upper back'],
    ['Straight-arm Pulldown', '2 × 12–15', 'Lats', 'vt', null],
    ['Face Pull', '3 × 15–20', 'Rear delts'],
    ['Incline Dumbbell Curl', '3 × 10–12', 'Biceps'],
  ],
  legsA: [
    ['Barbell Hip Thrust', '4 × 8–12 · 1s squeeze at the top', 'Glutes'],
    ['Romanian Deadlift', '3 × 8–10 · hips back, soft knees', 'Glutes & hamstrings'],
    ['Bulgarian Split Squat', '3 × 8–12 / leg · lean forward', 'Glutes'],
    ['Leg Press (feet high)', '3 × 10–15', 'Quads & glutes'],
    ['Cable Glute Kickback', '3 × 12–15 / leg', 'Glutes', 'gl', ['Leg Extension', '3 × 12–15', 'Quads']],
    ['Standing Calf Raise', '3 × 10–15', 'Calves'],
  ],
  pushB: [
    ['Barbell Bench Press', '3 × 5–8', 'Chest'],
    ['Machine Shoulder Press', '3 × 8–12', 'Shoulders'],
    ['Lean-away Cable Lateral Raise', '4 × 12–15 · each arm', 'Side delts'],
    ['Low-to-high Cable Fly', '3 × 12–15', 'Upper chest'],
    ['Dumbbell Lateral Raise', '3 × 15–20 · last set to failure', 'Side delts', 'vt', null],
    ['Triceps Pushdown', '3 × 10–15', 'Triceps'],
  ],
  pullB: [
    ['Neutral-grip Lat Pulldown', '4 × 8–12', 'Lats'],
    ['Single-arm Dumbbell Row', '3 × 8–12 / arm · pull to the hip', 'Lats'],
    ['Wide-grip Seated Cable Row', '3 × 10–12', 'Upper back'],
    ['Kneeling Single-arm Cable Pulldown', '2 × 12–15 / arm', 'Lats', 'vt', null],
    ['Reverse Pec Deck', '3 × 15–20', 'Rear delts'],
    ['Hammer Curl', '3 × 10–12', 'Biceps'],
  ],
  legsB: [
    ['Back Squat', '3 × 6–10', 'Quads & glutes'],
    ['Hip Thrust (machine or barbell)', '3 × 10–15', 'Glutes'],
    ['45° Back Extension (glute bias)', '3 × 12–15 · round the upper back', 'Glutes', 'gl', ['Leg Extension', '3 × 12–15', 'Quads']],
    ['Seated Leg Curl', '3 × 10–12', 'Hamstrings'],
    ['Hip Abduction Machine', '3 × 15–20 · lean forward', 'Upper glutes', 'gl', ['Walking Lunge', '2 × 10–12 / leg', 'Quads & glutes']],
    ['Seated Calf Raise', '3 × 12–15', 'Calves'],
  ],

  // ---------- Upper / Lower (4 days) ----------
  upperA: [
    ['Barbell Bench Press', '3 × 5–8', 'Chest'],
    ['Wide-grip Lat Pulldown', '3 × 8–12 · drive elbows to hips', 'Lats'],
    ['Seated Dumbbell Shoulder Press', '3 × 8–10', 'Shoulders'],
    ['Chest-supported Row', '3 × 8–12 · squeeze 1s', 'Upper back'],
    ['Dumbbell Lateral Raise', '3 × 12–20 · light, strict', 'Side delts'],
    ['Cable Lateral Raise', '3 × 12–15 · each arm', 'Side delts', 'vt', null],
    ['Triceps Pushdown', '2 × 10–15', 'Triceps'],
    ['Incline Dumbbell Curl', '2 × 10–12', 'Biceps'],
  ],
  lowerA: [
    ['Back Squat', '3 × 6–10', 'Quads & glutes'],
    ['Romanian Deadlift', '3 × 8–10 · hips back, soft knees', 'Glutes & hamstrings'],
    ['Barbell Hip Thrust', '3 × 8–12 · 1s squeeze at the top', 'Glutes'],
    ['Leg Extension', '2 × 12–15', 'Quads'],
    ['Seated Leg Curl', '3 × 10–12', 'Hamstrings'],
    ['Hip Abduction Machine', '3 × 15–20 · lean forward', 'Upper glutes', 'gl', null],
    ['Standing Calf Raise', '3 × 10–15', 'Calves'],
  ],
  upperB: [
    ['Incline Dumbbell Press', '3 × 6–10 · 2s lowering', 'Upper chest'],
    ['Pull-ups (assisted if needed)', '3 × 6–10 · full hang to chin over bar', 'Lats'],
    ['Wide-grip Seated Cable Row', '3 × 10–12', 'Upper back'],
    ['Machine Shoulder Press', '2 × 8–12', 'Shoulders'],
    ['Lean-away Cable Lateral Raise', '3 × 12–15 · each arm', 'Side delts', 'vt', null],
    ['Face Pull', '3 × 15–20', 'Rear delts'],
    ['Hammer Curl', '2 × 10–12', 'Biceps'],
  ],
  lowerB: [
    ['Barbell Hip Thrust', '4 × 8–12 · 1s squeeze at the top', 'Glutes'],
    ['Bulgarian Split Squat', '3 × 8–12 / leg · lean forward', 'Glutes'],
    ['Leg Press', '3 × 10–15', 'Quads'],
    ['Lying Leg Curl', '3 × 10–12', 'Hamstrings'],
    ['Cable Glute Kickback', '3 × 12–15 / leg', 'Glutes', 'gl', ['Leg Extension', '2 × 12–15', 'Quads']],
    ['Seated Calf Raise', '3 × 12–15', 'Calves'],
  ],

  // ---------- Full body (3 days) ----------
  fullA: [
    ['Back Squat', '3 × 6–10', 'Quads & glutes'],
    ['Barbell Bench Press', '3 × 6–8', 'Chest'],
    ['Wide-grip Lat Pulldown', '3 × 8–12', 'Lats'],
    ['Romanian Deadlift', '2 × 8–10', 'Glutes & hamstrings'],
    ['Dumbbell Lateral Raise', '3 × 12–20', 'Side delts'],
    ['Straight-arm Pulldown', '2 × 12–15', 'Lats', 'vt', null],
    ['Hip Abduction Machine', '2 × 15–20', 'Upper glutes', 'gl', null],
  ],
  fullB: [
    ['Barbell Hip Thrust', '3 × 8–12 · 1s squeeze at the top', 'Glutes'],
    ['Incline Dumbbell Press', '3 × 8–10', 'Upper chest'],
    ['Chest-supported Row', '3 × 8–12', 'Upper back'],
    ['Leg Press', '3 × 10–15', 'Quads'],
    ['Seated Dumbbell Shoulder Press', '2 × 8–10', 'Shoulders'],
    ['Cable Lateral Raise', '2 × 12–15 · each arm', 'Side delts', 'vt', null],
    ['Cable Glute Kickback', '2 × 12–15 / leg', 'Glutes', 'gl', null],
  ],
  fullC: [
    ['Bulgarian Split Squat', '3 × 8–12 / leg', 'Glutes & quads'],
    ['Pull-ups (assisted if needed)', '3 × 6–10', 'Lats'],
    ['Machine Chest Press', '3 × 8–12', 'Chest'],
    ['Seated Leg Curl', '3 × 10–12', 'Hamstrings'],
    ['Face Pull', '2 × 15–20', 'Rear delts'],
    ['Lean-away Cable Lateral Raise', '3 × 12–15 · each arm', 'Side delts', 'vt', null],
    ['45° Back Extension (glute bias)', '3 × 12–15', 'Glutes', 'gl', null],
  ],
};

const HOME: Record<TrainingSlot, Ex[]> = {
  pushA: [
    ['Push-ups (feet elevated)', '4 × 8–20', 'Upper chest'],
    ['Pike Push-ups', '3 × 6–12', 'Shoulders'],
    ['Lateral Raise (bottles/backpack)', '4 × 15–25', 'Side delts'],
    ['Lean-away Lateral Raise (door frame)', '3 × 12–20 · each arm', 'Side delts', 'vt', null],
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
    ['Frog Pump', '3 × 20–30', 'Glutes', 'gl', ['Wall Sit', '3 × 30–60 s', 'Quads']],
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
    ['Side-lying Hip Abduction', '3 × 15–25 / leg', 'Upper glutes', 'gl', ['Cossack Squat', '3 × 8–10 / side', 'Quads & adductors']],
    ['Calf Raise (stairs)', '3 × 15–20', 'Calves'],
  ],

  upperA: [
    ['Push-ups (feet elevated)', '4 × 8–20', 'Chest'],
    ['Pull-ups / Negatives', '4 × 5–10 · 4s lowering on negatives', 'Lats'],
    ['Pike Push-ups', '3 × 6–12', 'Shoulders'],
    ['Inverted Row (table/bar)', '3 × 8–15', 'Upper back'],
    ['Lateral Raise (bottles/backpack)', '3 × 15–25', 'Side delts'],
    ['Lean-away Lateral Raise (door frame)', '3 × 12–20 · each arm', 'Side delts', 'vt', null],
    ['Backpack Curl', '2 × 10–15', 'Biceps'],
  ],
  lowerA: [
    ['Backpack Squat (pause)', '3 × 12–20', 'Quads & glutes'],
    ['Single-leg RDL (backpack)', '3 × 10–12 / leg', 'Glutes & hamstrings'],
    ['Glute Bridge (backpack)', '3 × 12–20', 'Glutes'],
    ['Nordic Curl (negatives)', '3 × 4–6', 'Hamstrings'],
    ['Side-lying Hip Abduction', '3 × 15–25 / leg', 'Upper glutes', 'gl', null],
    ['Calf Raise (stairs)', '3 × 15–20', 'Calves'],
  ],
  upperB: [
    ['Deficit Push-ups (books)', '3 × 8–15', 'Chest'],
    ['Chin-ups', '4 × 5–10', 'Lats & biceps'],
    ['Decline Pike Push-ups', '3 × 6–10', 'Shoulders'],
    ['Single-arm Backpack Row', '3 × 10–15 / arm', 'Lats'],
    ['Prone Y-T-W Raise', '3 × 10 each', 'Rear delts'],
    ['Lateral Raise (bottles/backpack)', '3 × 15–25', 'Side delts', 'vt', null],
    ['Diamond Push-ups', '2 × 8–15', 'Triceps'],
  ],
  lowerB: [
    ['Single-leg Hip Thrust (couch)', '4 × 10–15 / leg', 'Glutes'],
    ['Bulgarian Split Squat', '3 × 10–15 / leg', 'Glutes & quads'],
    ['Deficit Reverse Lunge', '3 × 10–12 / leg', 'Glutes'],
    ['Frog Pump', '3 × 20–30', 'Glutes', 'gl', ['Wall Sit', '3 × 30–60 s', 'Quads']],
    ['Single-leg Calf Raise', '3 × 12–20 / leg', 'Calves'],
  ],

  fullA: [
    ['Backpack Squat (pause)', '3 × 12–20', 'Quads & glutes'],
    ['Push-ups (feet elevated)', '3 × 8–20', 'Chest'],
    ['Pull-ups / Negatives', '3 × 5–10', 'Lats'],
    ['Single-leg RDL (backpack)', '3 × 10–12 / leg', 'Glutes & hamstrings'],
    ['Lateral Raise (bottles/backpack)', '3 × 15–25', 'Side delts'],
    ['Lean-away Lateral Raise (door frame)', '2 × 12–20 · each arm', 'Side delts', 'vt', null],
    ['Frog Pump', '2 × 20–30', 'Glutes', 'gl', null],
  ],
  fullB: [
    ['Single-leg Hip Thrust (couch)', '3 × 10–15 / leg', 'Glutes'],
    ['Pike Push-ups', '3 × 6–12', 'Shoulders'],
    ['Inverted Row (table/bar)', '3 × 8–15', 'Upper back'],
    ['Bulgarian Split Squat', '3 × 10–15 / leg', 'Glutes & quads'],
    ['Towel Row (door)', '2 × 10–15', 'Lats', 'vt', null],
    ['Side-lying Hip Abduction', '2 × 15–25 / leg', 'Upper glutes', 'gl', null],
  ],
  fullC: [
    ['Deficit Reverse Lunge', '3 × 10–12 / leg', 'Glutes'],
    ['Chin-ups', '3 × 5–10', 'Lats & biceps'],
    ['Deficit Push-ups (books)', '3 × 8–15', 'Chest'],
    ['Nordic Curl (negatives)', '3 × 4–6', 'Hamstrings'],
    ['Prone Y-T-W Raise', '2 × 10 each', 'Rear delts'],
    ['Lateral Raise (bottles/backpack)', '3 × 15–25', 'Side delts', 'vt', null],
    ['Glute Bridge (backpack)', '3 × 12–20', 'Glutes', 'gl', null],
  ],
};

const FOCUS_TAGS: Record<Focus, Tag[]> = { both: ['vt', 'gl'], upper: ['vt'], lower: ['gl'], balanced: [] };

// ---------- Schedule ----------

/** Which weekdays hold a session (0 = Sunday, always rest), and the rolling order of workouts. */
export type Schedule = { days: Days; weekdays: number[]; queue: TrainingSlot[] };

const WEEKDAYS: Record<Days, number[]> = { 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] };
const QUEUES: Record<Days, TrainingSlot[]> = {
  3: ['fullA', 'fullB', 'fullC'],
  4: ['upperA', 'lowerA', 'upperB', 'lowerB'],
  5: ['upperA', 'lowerA', 'pushA', 'pullA', 'legsB'],
  6: ['pushA', 'pullA', 'legsA', 'pushB', 'pullB', 'legsB'],
};

export const scheduleFor = (days: Days = 6): Schedule => ({ days, weekdays: WEEKDAYS[days], queue: QUEUES[days] });
export const SIX_DAY = scheduleFor(6);

export const isTrainingWeekday = (key: string, sched: Schedule) => sched.weekdays.includes(parseDay(key).getDay());

export const SPLIT_INFO: Record<Days, { name: string; about: string }> = {
  3: { name: 'Full Body ×3', about: 'Full body on Monday, Wednesday and Friday. Every session trains your whole body.' },
  4: { name: 'Upper / Lower ×2', about: 'Upper, lower, rest, upper, lower: Monday, Tuesday, Thursday and Friday.' },
  5: { name: 'Upper / Lower + Push / Pull / Legs', about: 'Upper, lower, push, pull, legs, Monday to Friday.' },
  6: { name: 'Push / Pull / Legs ×2', about: 'Push, Pull, Legs, twice through, Monday to Saturday.' },
};

export const SLOT_INFO: Record<TrainingSlot, { name: string; sub: string }> = {
  pushA: { name: 'Push A', sub: 'Shoulder width — side delts & upper chest' },
  pullA: { name: 'Pull A', sub: 'Lat width — pull-ups & pulldowns' },
  legsA: { name: 'Legs A', sub: 'Glutes — hip thrust & hinge' },
  pushB: { name: 'Push B', sub: 'Press strength & side delts' },
  pullB: { name: 'Pull B', sub: 'Back thickness & rear delts' },
  legsB: { name: 'Legs B', sub: 'Glutes & quads — squat pattern' },
  upperA: { name: 'Upper A', sub: 'Heavy press & pulldown' },
  lowerA: { name: 'Lower A', sub: 'Squat & hinge' },
  upperB: { name: 'Upper B', sub: 'Incline press & pull-ups' },
  lowerB: { name: 'Lower B', sub: 'Glutes & single-leg work' },
  fullA: { name: 'Full Body A', sub: 'Squat, bench & pulldown' },
  fullB: { name: 'Full Body B', sub: 'Hip thrust, incline & row' },
  fullC: { name: 'Full Body C', sub: 'Split squat, pull-ups & press' },
};

// ---------- Building a session ----------

/** A session's exercises for this equipment, focus and goal. */
export function exercisesFor(slot: TrainingSlot, equipment: Equipment, focus: Focus, goal: Goal): Exercise[] {
  const tags = FOCUS_TAGS[focus];
  const out: Exercise[] = [];
  for (const [title, detail, f, tag, alt] of (equipment === 'home' ? HOME : GYM)[slot]) {
    if (!tag || tags.includes(tag)) out.push({ title, detail, focus: f });
    else if (alt) out.push({ title: alt[0], detail: alt[1], focus: alt[2] });
  }
  // Strength: the first two lifts go heavy. Bodyweight lifts can't, so they get a harder variation instead.
  if (goal === 'strength' && equipment === 'gym') {
    out[0] = { ...out[0], detail: '5 × 3–5 · rest 3 min · add weight when you get all 5' };
    if (out[1]) out[1] = { ...out[1], detail: '4 × 5–8 · rest 2 min' };
  }
  if (goal === 'strength' && equipment === 'home') {
    out[0] = { ...out[0], detail: `${out[0].detail} · hardest variation you can do for 5–8 reps` };
  }
  return out;
}

export const sessionSize = (slot: TrainingSlot, equipment: Equipment, focus: Focus) =>
  exercisesFor(slot, equipment, focus, 'muscle').length;

/** Lower-body work builds AGI, upper-body work builds STR. */
export const isLowerBody = (focus: string) => /glute|quad|hamstring|calf|calves|adductor|leg/i.test(focus);

/** Every exercise the program can give, with its focus, for looking up past sessions by quest id. */
export function exerciseCatalog(): Exercise[] {
  const out: Exercise[] = [];
  for (const table of [GYM, HOME])
    for (const list of Object.values(table))
      for (const [title, detail, focus, , alt] of list) {
        out.push({ title, detail, focus });
        if (alt) out.push({ title: alt[0], detail: alt[1], focus: alt[2] });
      }
  return out;
}
