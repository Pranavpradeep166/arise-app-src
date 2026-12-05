/// <reference types="node" />
// Core rules: run with `npm test`. Pure logic only, no React Native.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calorieCheck, prescriptionFor, ADAPTIVE_EMPTY, TrainingSlot } from '../src/lib/adaptive';
import { judge, needsCheckin, weekStart } from '../src/lib/checkin';
import { PROFILE_DEFAULTS, Profile, addDays, nutritionTargets, streak } from '../src/lib/game';
import { exercisesFor, scheduleFor } from '../src/lib/program';
import { planForDay, projectedSlot, required, slotOf } from '../src/lib/quests';
import { focusAt, mindQuests, FOCUS_TOTAL } from '../src/lib/skills';

const EX = ['ex-x'];
const profile: Profile = { name: 'T', sex: 'male', age: 24, heightCm: 178, weightKg: 68, equipment: 'gym', startDate: '2026-11-30', ...PROFILE_DEFAULTS };
const history = (done: Record<string, string[]>, today: string) => ({
  today,
  startDate: '2026-11-30',
  done,
  adaptive: ADAPTIVE_EMPTY,
  slotOf: (k: string) => slotOf(k, done, '2026-11-30'),
  trainingCount: (_: TrainingSlot) => 6,
});

test('Push/Pull/Legs runs in order Monday to Saturday, Sunday is rest', () => {
  const done = { '2026-11-30': EX, '2026-12-01': EX, '2026-12-02': EX };
  assert.equal(slotOf('2026-11-30', done, '2026-11-30'), 'pushA');
  assert.equal(slotOf('2026-12-01', done, '2026-11-30'), 'pullA');
  assert.equal(slotOf('2026-12-03', done, '2026-11-30'), 'pushB');
  assert.equal(slotOf('2026-12-06', done, '2026-11-30'), null); // Sunday
});

test('a missed day moves that workout to the next training day', () => {
  const done = { '2026-11-30': EX, '2026-12-01': EX }; // Wednesday missed
  assert.equal(slotOf('2026-12-02', done, '2026-11-30'), 'legsA');
  assert.equal(slotOf('2026-12-03', done, '2026-11-30'), 'legsA');
});

test('projection skips Sunday and assumes every day until then is trained', () => {
  const done = { '2026-11-30': EX };
  // 1 session done + Saturday assumed trained = 2, so Monday is the third workout.
  assert.equal(projectedSlot('2026-12-07', '2026-12-05', done, '2026-11-30'), 'legsA');
  assert.equal(projectedSlot('2026-12-06', '2026-12-05', done, '2026-11-30'), null);
});

test('sessions before the program start do not shift the queue', () => {
  assert.equal(slotOf('2026-12-05', { '2026-12-01': EX }, '2026-12-05'), 'pushA');
});

test('training plan has exercises and Sunday has none', () => {
  const tr = planForDay(profile, '2026-12-07', false, { slot: 'pullA' });
  assert.ok(tr.isTraining && tr.quests.filter((q) => q.kind === 'training').length >= 5);
  const sun = planForDay(profile, '2026-12-06', false, { slot: 'pushA' });
  assert.equal(sun.isTraining, false);
  assert.equal(sun.quests.filter((q) => q.kind === 'training').length, 0);
});

test('legs exercises earn AGI, push and pull earn STR', () => {
  const legs = planForDay(profile, '2026-12-07', false, { slot: 'legsA' }).quests.filter((q) => q.kind === 'training');
  const push = planForDay(profile, '2026-12-07', false, { slot: 'pushA' }).quests.filter((q) => q.kind === 'training');
  assert.ok(legs.every((q) => q.stat === 'AGI'));
  assert.ok(push.every((q) => q.stat === 'STR'));
});

test('Mind quests are a bonus and never required to clear the day', () => {
  const mind = mindQuests({}, '2026-12-07', false);
  const plan = planForDay(profile, '2026-12-07', false, { slot: 'pushA', mind });
  assert.ok(plan.quests.some((q) => q.kind === 'mind'));
  assert.ok(required(plan.quests).every((q) => q.kind !== 'mind'));
});

test('skill path advances only on finished focus blocks, and Sunday is a milestone', () => {
  assert.equal(mindQuests({}, '2026-12-07', false)[1].title, `Focus: ${focusAt(0).topic}`);
  const after = mindQuests({ '2026-12-07': ['int-focus'] }, '2026-12-08', false);
  assert.equal(after[1].title, `Focus: ${focusAt(1).topic}`);
  assert.equal(mindQuests({}, '2026-12-06', true)[1].id, 'int-milestone');
  assert.equal(focusAt(FOCUS_TOTAL).lap, 1); // loops back for review
});

test('progress: easy last time means push the load', () => {
  // A full week trained: Monday is Push A again, and last Push A was rated easy.
  const done = Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [addDays('2026-11-30', i), EX]));
  const h = { ...history(done, '2026-12-07'), adaptive: { ...ADAPTIVE_EMPTY, feel: { '2026-11-30': 'easy' as const } } };
  assert.equal(slotOf('2026-12-07', done, '2026-11-30'), 'pushA');
  assert.equal(prescriptionFor(h, 'pushA').mode, 'push');
});

test('two missed training days ease you back in', () => {
  const h = history({}, '2026-12-03');
  assert.equal(prescriptionFor(h, 'pushA').mode, 'comeback');
});

test('calories only move with enough data and at most once every 14 days', () => {
  const w = (d: string, kg: number) => ({ date: d, kg });
  assert.equal(calorieCheck([w('2026-12-01', 68)], ADAPTIVE_EMPTY, '2026-12-05'), null);
  const flat = [w('2026-11-10', 68), w('2026-11-20', 68), w('2026-12-01', 68)];
  const r = calorieCheck(flat, ADAPTIVE_EMPTY, '2026-12-01');
  assert.ok(r && r.kcalAdjust > 0, 'no gain means eat more');
  assert.equal(calorieCheck(flat, { ...ADAPTIVE_EMPTY, ...r! }, addDays('2026-12-01', 5)), null);
});

test('weekly weigh-in is due once per Monday-start week', () => {
  assert.equal(weekStart('2026-12-06'), '2026-11-30');
  assert.equal(needsCheckin([{ date: '2026-12-01', kg: 68 }], '2026-12-05'), false);
  assert.equal(needsCheckin([{ date: '2026-11-29', kg: 68 }], '2026-12-05'), true);
});

test('streak counts consecutive cleared days, including yesterday if today is open', () => {
  assert.equal(streak(new Set(['2026-12-03', '2026-12-04']), '2026-12-05'), 2);
  assert.equal(streak(new Set(['2026-12-03']), '2026-12-05'), 0);
});

// ---------- Plans for any user ----------

const titles = (slot: TrainingSlot, p: Partial<Profile> = {}) => {
  const q = { ...profile, ...p };
  return exercisesFor(slot, q.equipment, q.focus, q.goal).map((e) => e.title);
};

test('old saves keep the exact program: 6-day PPL, V-taper + glutes, lean bulk', () => {
  assert.deepEqual(PROFILE_DEFAULTS, { goal: 'muscle', focus: 'both', days: 6 });
  assert.deepEqual(titles('legsB'), [
    'Back Squat',
    'Hip Thrust (machine or barbell)',
    '45° Back Extension (glute bias)',
    'Seated Leg Curl',
    'Hip Abduction Machine',
    'Seated Calf Raise',
  ]);
  assert.equal(titles('pushA').length, 6);
  // Calories match the original formula: Mifflin-St Jeor × 1.55 + 300, rounded to 50.
  const bmr = 10 * 68 + 6.25 * 178 - 5 * 24 + 5;
  assert.equal(nutritionTargets(profile).calories, Math.round((bmr * 1.55 + 300) / 50) * 50);
  assert.equal(nutritionTargets(profile).proteinG, 136);
});

test('focus swaps the extra work: glute focus trims upper extras, V-taper trims glute extras', () => {
  assert.ok(!titles('pushA', { focus: 'lower' }).includes('Cable Lateral Raise'));
  assert.ok(titles('pushA', { focus: 'lower' }).includes('Cable Chest Fly'));
  assert.ok(titles('legsB', { focus: 'upper' }).includes('Walking Lunge'));
  assert.ok(!titles('legsB', { focus: 'upper' }).includes('Hip Abduction Machine'));
  assert.ok(titles('lowerA', { focus: 'lower' }).includes('Hip Abduction Machine'));
  assert.ok(!titles('lowerA', { focus: 'balanced' }).includes('Hip Abduction Machine'));
});

test('days a week picks the split and the rest days', () => {
  const three = scheduleFor(3);
  const done = { '2026-11-30': EX };
  assert.equal(slotOf('2026-11-30', done, '2026-11-30', three), 'fullA');
  assert.equal(slotOf('2026-12-01', done, '2026-11-30', three), null); // Tuesday rest
  assert.equal(slotOf('2026-12-02', done, '2026-11-30', three), 'fullB');
  const four = scheduleFor(4);
  // Missed Monday: Tuesday still runs Upper A.
  assert.equal(slotOf('2026-12-01', {}, '2026-11-30', four), 'upperA');
  assert.equal(slotOf('2026-12-02', {}, '2026-11-30', four), null); // Wednesday rest
  assert.equal(projectedSlot('2026-12-03', '2026-11-30', {}, '2026-11-30', four), 'upperB');
  assert.deepEqual(scheduleFor(5).weekdays, [1, 2, 3, 4, 5]);
});

test('strength goal makes the first lifts heavy', () => {
  const ex = exercisesFor('lowerA', 'gym', 'balanced', 'strength');
  assert.match(ex[0].detail, /^5 × 3–5/);
  assert.match(ex[1].detail, /^4 × 5–8/);
});

test('fat loss: deficit, high protein, steps every day and cardio on rest days', () => {
  const her: Profile = { ...profile, sex: 'female', age: 27, heightCm: 162, weightKg: 70, goal: 'fatloss', focus: 'lower', days: 4 };
  const t = nutritionTargets(her);
  assert.ok(t.calories < t.maintenance - 300);
  assert.ok(t.calories >= 1200);
  assert.ok(t.paceKg[1] < 0);
  const mon = planForDay(her, '2026-11-30', false, { slot: 'upperA' });
  assert.ok(mon.quests.some((q) => q.id === 'steps'));
  assert.ok(mon.quests.some((q) => q.title === 'Cable Chest Fly') === false);
  const wed = planForDay(her, '2026-12-02', false, { slot: null });
  assert.equal(wed.isTraining, false);
  assert.equal(wed.quests.find((q) => q.id === 'walk')?.title, 'Cardio 30 min');
  assert.match(planForDay(her, '2026-11-30', true, { slot: 'upperA' }).quests[0].title, /walk/);
});

test('no deficit for an underweight body, whatever the goal', () => {
  const t = nutritionTargets({ ...profile, weightKg: 55, goal: 'fatloss' });
  assert.equal(t.deficitBlocked, true);
  assert.ok(t.calories >= t.maintenance);
});

test('fat loss calories go down when the scale stalls, and the verdict says so', () => {
  const w = (d: string, kg: number) => ({ date: d, kg });
  const flat = [w('2026-11-10', 70), w('2026-11-20', 70), w('2026-12-01', 70)];
  const r = calorieCheck(flat, ADAPTIVE_EMPTY, '2026-12-01', [-1, -0.5]);
  assert.ok(r && r.kcalAdjust < 0);
  assert.equal(judge(flat, ADAPTIVE_EMPTY, '2026-12-01', 0, [-1, -0.5]).tone, 'slow');
  assert.equal(judge(flat, ADAPTIVE_EMPTY, '2026-12-01', 0).tone, 'slow'); // lean bulk: no gain is slow too
});
