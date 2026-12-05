// The facts Claude gets for the System's messages: game state only, no name or identifying details.
import { Feel, weeklyTrend } from './adaptive';
import { FOCUS_INFO, GOAL_INFO, Profile, addDays, formatPace, nutritionTargets, parseDay, rankFor } from './game';
import { DayPlan } from './quests';

type State = {
  profile: Profile;
  today: string;
  level: number;
  streak: number;
  missedYesterday: boolean;
  cleared: string[];
  feel: Record<string, Feel>;
  weights: { date: string; kg: number }[];
  kcalAdjust: number;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

function common(s: State) {
  const t = nutritionTargets(s.profile, s.kcalAdjust);
  const trend = weeklyTrend(s.weights, s.today);
  return {
    goal: GOAL_INFO[s.profile.goal].label,
    focus: FOCUS_INFO[s.profile.focus].label,
    trainingDaysPerWeek: s.profile.days,
    place: s.profile.equipment,
    level: s.level,
    rank: rankFor(s.level).title,
    streakDays: s.streak,
    targetWeeklyWeightChange: formatPace(t.paceKg),
    weightTrendKgPerWeek: trend == null ? null : round2(trend),
    dailyCalories: t.calories,
    dailyProteinG: t.proteinG,
  };
}

export function briefingFacts(s: State, plan: DayPlan, next: { key: string; plan: DayPlan } | null) {
  const clearedLast7 = Array.from({ length: 7 }, (_, i) => addDays(s.today, -1 - i)).filter((k) => s.cleared.includes(k)).length;
  const lastRatings = Object.keys(s.feel)
    .filter((k) => k < s.today)
    .sort()
    .slice(-3)
    .map((k) => s.feel[k]);
  return {
    ...common(s),
    weekday: parseDay(s.today).toLocaleDateString('en-US', { weekday: 'long' }),
    missedYesterday: s.missedYesterday,
    daysClearedInLast7: clearedLast7,
    lastSessionRatings: lastRatings, // easy / right / hard, oldest first
    today: plan.isTraining
      ? {
          type: 'training',
          workout: plan.dayName,
          about: plan.subtitle,
          mainLifts: plan.quests.filter((q) => q.kind === 'training').slice(0, 3).map((q) => `${q.title} ${q.detail}`),
          systemAdjustment: plan.note || null,
        }
      : { type: 'rest', nextWorkout: next ? `${next.plan.dayName} on ${parseDay(next.key).toLocaleDateString('en-US', { weekday: 'long' })}` : null },
    otherQuests: plan.quests.filter((q) => q.kind !== 'training' && q.kind !== 'mind').map((q) => q.title),
  };
}

export function verdictFacts(s: State, v: { tone: string; lines: string[] }) {
  return {
    ...common(s),
    tone: v.tone, // first, onPace, slow, losing, fast (for fat loss: slow = stalled, losing = gained weight)
    weighInSummary: v.lines[0] ?? null,
  };
}
