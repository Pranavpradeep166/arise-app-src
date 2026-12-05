// Daily quest generator: today's workout from the user's program (see program.ts), plus fuel and recovery.
// Rule-based; the adaptive rules in adaptive.ts change the details from what you log.

import { Mode, Prescription, TrainingSlot, adaptExercise } from './adaptive';
import { Equipment, Focus, PROFILE_DEFAULTS, Profile, Stat, addDays, bmi, nutritionTargets } from './game';
import { SIX_DAY, SLOT_INFO, Schedule, exercisesFor, isLowerBody, isTrainingWeekday, scheduleFor, sessionSize } from './program';

export { SLOT_INFO };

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

type Done = Record<string, string[]>;

/** The user's schedule. Older profiles without `days` get the original 6-day plan. */
export const scheduleOf = (p: Pick<Profile, 'days'> | null | undefined) => scheduleFor(p?.days ?? PROFILE_DEFAULTS.days);

/** Rest days come from the schedule; Sunday is always one. */
export const isTrainingDay = (key: string, sched: Schedule = SIX_DAY) => isTrainingWeekday(key, sched);

const trainedOn = (done: Done, key: string) => (done[key] ?? []).some((id) => id.startsWith('ex-'));

/** Sessions trained from `since` up to, not including, `key`. */
function sessionsBefore(key: string, done: Done, since: string) {
  let n = 0;
  for (const k of Object.keys(done)) if (k >= since && k < key && trainedOn(done, k)) n++;
  return n;
}

/**
 * Which workout a day holds (null on a rest day): the next one in the queue after every session trained
 * so far. A missed day doesn't skip a workout; the next training day runs it instead.
 */
export function slotOf(key: string, done: Done, since: string, sched: Schedule = SIX_DAY): TrainingSlot | null {
  if (!isTrainingDay(key, sched)) return null;
  return sched.queue[sessionsBefore(key, done, since) % sched.queue.length];
}

/**
 * Like slotOf, but for a day after today it assumes every training day from today on gets done,
 * so the week ahead shows the order the queue will actually run in.
 */
export function projectedSlot(key: string, today: string, done: Done, since: string, sched: Schedule = SIX_DAY): TrainingSlot | null {
  if (key <= today) return slotOf(key, done, since, sched);
  if (!isTrainingDay(key, sched)) return null;
  let n = sessionsBefore(today, done, since);
  for (let k = today; k < key; k = addDays(k, 1)) if (isTrainingDay(k, sched)) n++;
  return sched.queue[n % sched.queue.length];
}

/** Weekdays with a workout, for reminders. jsDay: 0 = Sunday. */
export const trainingDays = (sched: Schedule = SIX_DAY) => sched.weekdays.map((jsDay) => ({ jsDay }));

export const trainingCount = (equipment: Equipment, slot: TrainingSlot, focus: Focus = PROFILE_DEFAULTS.focus) =>
  sessionSize(slot, equipment, focus);

/** Quests that count toward clearing the day. Mind quests are a bonus: they earn INT but never break a streak. */
export const required = (qs: Quest[]) => qs.filter((q) => q.kind !== 'mind');

const CALORIE_NOTE: Record<Profile['goal'], string> = {
  muscle: 'Lean-bulk surplus',
  strength: 'Small surplus for strength',
  recomp: 'Slight deficit to lose fat while you build',
  fatloss: 'Deficit for fat loss',
};

/** Missing a day costs something that moves you toward your goal. */
function penaltyFor(p: Profile) {
  if ((p.goal === 'fatloss' || p.goal === 'recomp') && bmi(p) >= 18.5)
    return { title: 'Penalty: 30-min brisk walk + 50 squats', detail: 'You failed yesterday’s quest. The System collects in sweat.' };
  if (bmi(p) < 18.5 || p.goal === 'muscle')
    return {
      title: 'Penalty: extra 500 kcal meal + 50 push-ups',
      detail: `You failed yesterday’s quest. ${bmi(p) < 18.5 ? 'Underweight hunters' : 'Builders'} pay in food.`,
    };
  return { title: 'Penalty: 50 push-ups + 50 squats', detail: 'You failed yesterday’s quest. Pay it before today’s training.' };
}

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
  const p = { ...PROFILE_DEFAULTS, ...profile };
  const slot = isTrainingDay(key, scheduleOf(p)) ? adapt.slot : null;
  const cutting = (p.goal === 'fatloss' || p.goal === 'recomp') && !t.deficitBlocked;
  const isTraining = !!slot;
  const quests: Quest[] = [];

  if (!slot) {
    quests.push(
      p.goal === 'fatloss' && !t.deficitBlocked
        ? { id: 'walk', kind: 'recovery', title: 'Cardio 30 min', detail: 'Brisk walk, cycling or incline treadmill · you can still talk', stat: 'AGI', xp: 15 }
        : { id: 'walk', kind: 'recovery', title: 'Light Walk', detail: '20–30 min outside · easy pace', stat: 'AGI', xp: 15 },
      { id: 'mobility', kind: 'recovery', title: 'Mobility Flow', detail: '10 min · hips, thoracic spine, shoulders', stat: 'AGI', xp: 15 },
    );
  } else {
    // Lower-body work builds AGI; upper-body work builds STR.
    exercisesFor(slot, p.equipment, p.focus, p.goal).forEach(({ title, detail: base, focus }) => {
      const { detail, cue } = adaptExercise(base, rx.mode, p.equipment === 'home');
      const stat: Stat = isLowerBody(focus) ? 'AGI' : 'STR';
      quests.push({ id: `ex-${slug(title)}`, kind: 'training', title, detail, focus, cue, stat, xp: 15 });
    });
  }

  // Dieting: daily steps burn energy without eating into recovery from lifting.
  if (cutting) {
    const steps = p.goal === 'fatloss' ? '8,000' : '7,000';
    quests.push({ id: 'steps', kind: 'recovery', title: `${steps}+ steps`, detail: 'Spread through the day · walks after meals help', stat: 'AGI', xp: 15 });
  }

  if (adapt.mind) quests.push(...adapt.mind);

  quests.push(
    { id: 'protein', kind: 'nutrition', title: `Protein ${t.proteinG} g`, detail: 'Spread over 4 meals · eggs, chicken, paneer, whey, dal', stat: 'DIS', xp: 25 },
    { id: 'calories', kind: 'nutrition', title: `Eat ${t.calories.toLocaleString()} kcal`, detail:
        kcalAdjust !== 0
          ? `Adjusted ${kcalAdjust > 0 ? '+' : ''}${kcalAdjust} kcal from your weight trend`
          : t.deficitBlocked
            ? `Maintenance: your BMI is too low for a deficit (≈ ${t.maintenance.toLocaleString()})`
            : `${CALORIE_NOTE[p.goal]} (maintenance ≈ ${t.maintenance.toLocaleString()})`,
      stat: 'DIS',
      xp: 25,
    },
    { id: 'water', kind: 'nutrition', title: `Water ${t.waterL} L`, detail: 'Keep a bottle on you', stat: 'VIT', xp: 10 },
    { id: 'sleep', kind: 'recovery', title: 'Sleep 8 hours', detail: 'Muscle is built while you sleep', stat: 'VIT', xp: 20 },
  );

  if (missedYesterday) quests.unshift({ id: 'penalty', kind: 'penalty', ...penaltyFor(p), stat: 'DIS', xp: 30 });

  return {
    dayName: slot ? SLOT_INFO[slot].name : 'Rest Day',
    subtitle: slot ? SLOT_INFO[slot].sub : cutting ? 'Recover · walk, eat well, sleep' : 'Recover · eat, sleep, grow',
    isTraining,
    slot,
    mode: isTraining ? rx.mode : 'base',
    note: isTraining ? rx.why : '',
    quests,
  };
}
