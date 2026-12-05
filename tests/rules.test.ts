/// <reference types="node" />
// Core rules: run with `npm test`. Pure logic only, no React Native.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calorieCheck, prescriptionFor, ADAPTIVE_EMPTY, TrainingSlot } from '../src/lib/adaptive';
import { needsCheckin, weekStart } from '../src/lib/checkin';
import { addDays, streak } from '../src/lib/game';
import { planForDay, projectedSlot, required, slotOf } from '../src/lib/quests';
import { focusAt, mindQuests, FOCUS_TOTAL } from '../src/lib/skills';

const EX = ['ex-x'];
const profile = { name: 'T', sex: 'male' as const, age: 24, heightCm: 178, weightKg: 68, equipment: 'gym' as const, startDate: '2026-11-30' };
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
