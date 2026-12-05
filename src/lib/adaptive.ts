// The adaptive "System": on-device rules that change the plan from what you log.
//
// Evidence behind the rules (kept deliberately conservative):
// - Pace per goal (see PACE_PCT in game.ts). Lean bulk: ~0.25–0.5% bodyweight per week (Iraki et al. 2019, Sports; Slater et al. 2019).
//   Slower gain is leaner (Garthe et al. 2013), so we only nudge calories in small 150 kcal steps.
// - Progression by effort: double progression (add reps inside the range, then load) and
//   autoregulating by how hard the session felt. Load autoregulation performs about as well as fixed
//   progressions for strength and size (Hickmott et al. 2022, Sports Med Open), and is easier to stick to.
// - Deload after repeated very hard sessions or a training gap: keep the weights, cut sets ~40%.

import { addDays, parseDay } from './game';

export type Feel = 'easy' | 'right' | 'hard';
export type TrainingSlot =
  | 'pushA' | 'pullA' | 'legsA' | 'pushB' | 'pullB' | 'legsB'
  | 'upperA' | 'lowerA' | 'upperB' | 'lowerB'
  | 'fullA' | 'fullB' | 'fullC';

export type AdaptiveData = {
  feel: Record<string, Feel>; // dayKey -> how the training session felt
  deloadUntil: string | null; // last dayKey of an active deload
  kcalAdjust: number; // added to the formula's calorie target
  kcalAdjustedOn: string | null;
};

export const ADAPTIVE_EMPTY: AdaptiveData = { feel: {}, deloadUntil: null, kcalAdjust: 0, kcalAdjustedOn: null };

export type Mode = 'base' | 'push' | 'progress' | 'hold' | 'deload' | 'comeback';

/** What the next session of a given slot should look like, and why. */
export type Prescription = { mode: Mode; why: string };

type History = {
  today: string;
  startDate: string;
  done: Record<string, string[]>;
  adaptive: AdaptiveData;
  slotOf: (dayKey: string) => TrainingSlot | null;
  trainingCount: (slot: TrainingSlot) => number; // exercises in that slot
};

const trainedOn = (h: History, day: string) => (h.done[day] ?? []).filter((id) => id.startsWith('ex-')).length;

/** How a past session went: the rating if given, otherwise inferred from how much got done. */
export function sessionFeel(h: History, day: string): Feel | null {
  const slot = h.slotOf(day);
  if (!slot) return null;
  const n = trainedOn(h, day);
  if (n === 0) return null;
  if (h.adaptive.feel[day]) return h.adaptive.feel[day];
  return n >= h.trainingCount(slot) ? 'right' : 'hard'; // couldn't finish = treat as hard
}

/** Training days in the last week (before today) that were skipped entirely. */
export function missedTrainingDays(h: History) {
  let missed = 0;
  for (let i = 1; i <= 7; i++) {
    const d = addDays(h.today, -i);
    if (d < h.startDate) break;
    if (h.slotOf(d) && trainedOn(h, d) === 0) missed++;
  }
  return missed;
}

/** True when the most recent training day before today was skipped (you haven't trained since). */
function lastTrainingDayMissed(h: History) {
  for (let i = 1; i <= 7; i++) {
    const d = addDays(h.today, -i);
    if (d < h.startDate) return false;
    if (h.slotOf(d)) return trainedOn(h, d) === 0;
  }
  return false;
}

export function prescriptionFor(h: History, slot: TrainingSlot): Prescription {
  const du = h.adaptive.deloadUntil;
  // A deload covers the 7 days after the rating that triggered it (not the day itself).
  if (du && h.today <= du && h.today >= addDays(du, -6)) {
    const until = parseDay(du).toLocaleDateString(undefined, { weekday: 'long' });
    return { mode: 'deload', why: `Deload until ${until}: you rated two sessions in a row as too hard.` };
  }
  if (missedTrainingDays(h) >= 2 && lastTrainingDayMissed(h)) {
    return { mode: 'comeback', why: 'You missed 2 training days this week, so today eases you back in.' };
  }
  // Last time this same workout was done, within 4 weeks.
  for (let i = 1; i <= 28; i++) {
    const d = addDays(h.today, -i);
    if (d < h.startDate) break;
    if (h.slotOf(d) !== slot) continue;
    const feel = sessionFeel(h, d);
    if (!feel) continue;
    if (feel === 'easy') return { mode: 'push', why: 'Last time this felt easy, so the System raised the load.' };
    if (feel === 'hard') return { mode: 'hold', why: 'Last time this felt hard, so hold the same weights.' };
    return { mode: 'progress', why: 'Last time felt right. Beat it by one rep.' };
  }
  return { mode: 'base', why: '' };
}

/** Rewrites an exercise for the chosen mode. Returns the new detail and a short coaching cue. */
export function adaptExercise(detail: string, mode: Mode, home: boolean): { detail: string; cue?: string } {
  switch (mode) {
    case 'deload':
    case 'comeback': {
      const cut = detail.replace(/^(\d+) ×/, (_, n) => `${Math.max(2, Math.round(Number(n) * 0.6))} ×`);
      return { detail: cut, cue: 'Same weights, stop 3 reps short of failure' };
    }
    case 'push':
      return { detail, cue: home ? 'Harder variation, or +2 reps a set' : 'Add 2.5–5 kg to your working sets' };
    case 'progress':
      return { detail, cue: home ? '+1 rep a set over last time' : '+1 rep, or +2.5 kg once you hit the top of the range' };
    case 'hold':
      return { detail, cue: 'Repeat last session’s weights' };
    default:
      return { detail };
  }
}

/** After rating a session: two "too hard" sessions in a row start a 1-week deload. */
export function afterRating(h: History, day: string, feel: Feel): Pick<AdaptiveData, 'deloadUntil'> {
  if (feel !== 'hard') return { deloadUntil: h.adaptive.deloadUntil };
  for (let i = 1; i <= 14; i++) {
    const d = addDays(day, -i);
    if (d < h.startDate) break;
    const prev = sessionFeel(h, d);
    if (!prev) continue;
    return { deloadUntil: prev === 'hard' ? addDays(day, 7) : h.adaptive.deloadUntil };
  }
  return { deloadUntil: h.adaptive.deloadUntil };
}

// ---------- Weight trend & calories ----------

/** Least-squares weight trend in kg/week over the last 21 days, or null if there isn't enough data. */
export function weeklyTrend(weights: { date: string; kg: number }[], today: string) {
  const from = addDays(today, -21);
  const pts = weights.filter((w) => w.date >= from);
  if (pts.length < 3) return null;
  const t0 = parseDay(pts[0].date).getTime();
  const xs = pts.map((w) => (parseDay(w.date).getTime() - t0) / 86_400_000);
  if (xs[xs.length - 1] < 10) return null; // need at least ~10 days to see past water swings
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = pts.reduce((a, w) => a + w.kg, 0) / pts.length;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (pts[i].kg - my);
    den += (x - mx) ** 2;
  });
  return den ? (num / den) * 7 : null;
}

export const KCAL_STEP = 150;
const COOLDOWN_DAYS = 14;

/**
 * Nudges the calorie target toward the goal's weekly pace, in % of bodyweight (lean bulk: 0.25–0.5% gain;
 * fat loss: 0.5–1% loss). Returns null when nothing should change.
 */
export function calorieCheck(
  weights: { date: string; kg: number }[],
  adaptive: AdaptiveData,
  today: string,
  pacePct: readonly [number, number] = [0.25, 0.5],
) {
  if (adaptive.kcalAdjustedOn && addDays(adaptive.kcalAdjustedOn, COOLDOWN_DAYS) > today) return null;
  const trend = weeklyTrend(weights, today);
  if (trend == null) return null;
  const current = weights[weights.length - 1].kg;
  const pct = (trend / current) * 100;
  let step = 0;
  if (pct < pacePct[0]) step = KCAL_STEP;
  else if (pct > pacePct[1]) step = -KCAL_STEP;
  if (!step) return null;
  const kcalAdjust = Math.max(-450, Math.min(600, adaptive.kcalAdjust + step));
  if (kcalAdjust === adaptive.kcalAdjust) return null;
  return { kcalAdjust, kcalAdjustedOn: today };
}
