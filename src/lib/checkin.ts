// Weekly weigh-in: the System asks for your weight once a week, then judges your progress.
// Pure rules and a bank of lines; no AI, nothing leaves the phone.
import { AdaptiveData, calorieCheck, weeklyTrend } from './adaptive';
import { addDays, parseDay } from './game';

export type Weight = { date: string; kg: number };
export type VerdictTone = 'first' | 'onPace' | 'slow' | 'losing' | 'fast';

export type Verdict = {
  tone: VerdictTone;
  headline: string;
  lines: string[];
  body: string; // the judgement line inside `lines`; Claude may reword it, the factual lines stay
  kcal: { kcalAdjust: number; kcalAdjustedOn: string } | null;
};

/** Monday of the week containing `key`. */
export function weekStart(key: string) {
  const offset = (parseDay(key).getDay() + 6) % 7;
  return addDays(key, -offset);
}

/** True when nothing has been logged since this week's Monday. */
export const needsCheckin = (weights: Weight[], today: string) => {
  const from = weekStart(today);
  return !weights.some((w) => w.date >= from);
};

const pick = <T,>(arr: T[], seed: number) => arr[Math.abs(seed) % arr.length];

const BANK: Record<VerdictTone, { headline: string[]; body: string[] }> = {
  first: {
    headline: ['Measurement recorded.'],
    body: ['The System has your starting point. Next week, it judges.', 'Baseline set. From here on, every kilogram is accounted for.'],
  },
  onPace: {
    headline: ['Progress confirmed.', 'The System approves.', 'On course.'],
    body: [
      'Your gain is inside the lean-bulk range. Muscle, not fat. Do not change a thing.',
      'Steady and clean. This is how a frame is built. Hold the line.',
      'Exactly the pace the System asked for. Keep eating, keep lifting.',
    ],
  },
  slow: {
    headline: ['Insufficient growth.', 'The scale did not move enough.', 'Warning: stalling.'],
    body: [
      'You cannot build muscle on an empty plate. Eat every meal the System assigns.',
      'Training without fuel is wasted effort. The surplus is not optional.',
      'Your lifts are writing cheques your kitchen is not cashing. Eat.',
    ],
  },
  losing: {
    headline: ['Weight lost. Unacceptable.', 'You are going backwards.', 'Regression detected.'],
    body: [
      'A hunter who shrinks does not rank up. Every meal, every day, starting now.',
      'You are underfeeding the muscle you trained for. Fix it this week.',
      'The System does not reward hunger. Hit your calories and your protein.',
    ],
  },
  fast: {
    headline: ['Too fast.', 'Gaining beyond the limit.', 'Excess detected.'],
    body: [
      'Weight is climbing faster than muscle can grow. The rest is fat. Tighten up.',
      'A bulk is not a licence to eat everything. Stay on the targets, not above them.',
      'Slow down. A lean frame is built slowly, not stuffed.',
    ],
  },
};

/** The same verdicts for a fat-loss or recomp goal: "slow" is a stall, "losing" is gaining weight. */
const CUT_BANK: Record<VerdictTone, { headline: string[]; body: string[] }> = {
  first: BANK.first,
  onPace: {
    headline: ['Progress confirmed.', 'The System approves.', 'On course.'],
    body: [
      'Fat is coming off at a pace your muscle can survive. Do not change a thing.',
      'Steady and clean. Keep lifting heavy and keep your protein high.',
      'Exactly the pace the System asked for. Hold the line.',
    ],
  },
  slow: {
    headline: ['The scale is not moving.', 'Fat loss stalled.', 'Warning: stalling.'],
    body: [
      'Hold the calorie target exactly for a week. Weekend extras add up fast.',
      'Count everything: oil, drinks, snacks. The System cannot fix what it cannot see.',
      'Hit your step count every day. Movement is the quiet half of a cut.',
    ],
  },
  losing: {
    headline: ['Weight gained.', 'Wrong direction.', 'Regression detected.'],
    body: [
      'You are eating above the target. Log every meal this week and stay on it.',
      'The System set a deficit. Right now you are not in one. Fix it this week.',
    ],
  },
  fast: {
    headline: ['Too fast.', 'Losing beyond the limit.', 'Excess loss detected.'],
    body: [
      'Dropping this fast costs muscle. Eat the full target and keep lifting heavy.',
      'A crash cut burns strength along with fat. Slow down and eat your calories.',
    ],
  },
};

/**
 * Judge this week's weigh-in. `weights` must already include the new reading.
 * `seed` varies which lines are used, so the System doesn't repeat itself every week.
 */
export function judge(
  weights: Weight[],
  adaptive: AdaptiveData,
  today: string,
  seed: number,
  pacePct: readonly [number, number] = [0.25, 0.5],
): Verdict {
  const [lo, hi] = pacePct;
  const cutting = hi <= 0;
  const latest = weights[weights.length - 1];
  const prior = [...weights].reverse().find((w) => w.date <= addDays(today, -5));
  const kcal = calorieCheck(weights, adaptive, today, pacePct);
  const lines: string[] = [];

  let tone: VerdictTone = 'first';
  if (prior) {
    // Prefer the multi-week trend; fall back to the change since the last reading.
    const trend = weeklyTrend(weights, today);
    const days = (parseDay(latest.date).getTime() - parseDay(prior.date).getTime()) / 86_400_000;
    const perWeek = trend ?? ((latest.kg - prior.kg) / days) * 7;
    const pct = (perWeek / latest.kg) * 100;
    tone = cutting
      ? pct > Math.max(hi, 0) + 0.1 ? 'losing' : pct > hi ? 'slow' : pct < lo ? 'fast' : 'onPace'
      : pct < Math.min(0, lo) ? 'losing' : pct < lo ? 'slow' : pct > hi ? 'fast' : 'onPace';
    const delta = latest.kg - prior.kg;
    lines.push(
      `${delta >= 0 ? '+' : ''}${delta.toFixed(1)} kg since ${parseDay(prior.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}. ` +
        `Pace: ${perWeek >= 0 ? '+' : ''}${perWeek.toFixed(2)} kg a week.`,
    );
  }

  const bank = (cutting ? CUT_BANK : BANK)[tone];
  const body = pick(bank.body, seed);
  lines.push(body);

  // A skipped weigh-in last week gets called out.
  const lastWeek = weekStart(addDays(today, -7));
  const missedLastWeek = prior && !weights.some((w) => w.date >= lastWeek && w.date < weekStart(today));
  if (missedLastWeek) lines.push('You skipped last week’s weigh-in. The System cannot guide what it cannot see.');

  if (kcal) {
    const step = kcal.kcalAdjust - adaptive.kcalAdjust;
    lines.push(`Calories ${step > 0 ? 'raised' : 'lowered'} by ${Math.abs(step)} kcal a day, starting now.`);
  }

  return { tone, headline: pick(bank.headline, seed), lines, body, kcal };
}
