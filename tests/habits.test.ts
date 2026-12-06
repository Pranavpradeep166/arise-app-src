/// <reference types="node" />
// Daily habits: streaks, XP with the all-habits bonus, adding habits. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PUSHUPS, withPushups, ALL_HABITS_BONUS, DEFAULT_HABITS, HABIT_XP, Habit, cleanHabits, habitStreak, habitXp, newHabit } from '../src/lib/habits';

test('habit streak counts back from today, or from yesterday before today is ticked', () => {
  const log = { '2026-12-05': ['a'], '2026-12-06': ['a'], '2026-12-07': ['a', 'b'] };
  assert.equal(habitStreak(log, 'a', '2026-12-07'), 3);
  assert.equal(habitStreak(log, 'a', '2026-12-08'), 3); // not ticked yet today: still alive
  assert.equal(habitStreak(log, 'a', '2026-12-09'), 0); // a day was missed
  assert.equal(habitStreak(log, 'b', '2026-12-07'), 1);
});

test('ticking gives XP, the last habit adds the bonus, and unticking takes both back', () => {
  const habits: Habit[] = [
    { id: 'a', title: 'A', group: 'body' },
    { id: 'b', title: 'B', group: 'mind' },
  ];
  const first = habitXp([], habits, 'a');
  assert.deepEqual([first.xp, first.on], [HABIT_XP, true]);
  const last = habitXp(first.ticked, habits, 'b');
  assert.equal(last.xp, HABIT_XP + ALL_HABITS_BONUS);
  const undo = habitXp(last.ticked, habits, 'a');
  assert.equal(undo.xp, -HABIT_XP - ALL_HABITS_BONUS);
  assert.equal(undo.on, false);
});

test('new habits get a unique id, and blank titles are refused', () => {
  const h = newHabit('  Stretch  10 min ', 'body', DEFAULT_HABITS)!;
  assert.deepEqual(h, { id: 'h-stretch-10-min', title: 'Stretch 10 min', group: 'body' });
  assert.equal(newHabit('Stretch 10 min', 'body', [h])!.id, 'h-stretch-10-min-2');
  assert.equal(newHabit('   ', 'mind', []), null);
});

test('old saves get the default habits; a saved empty list stays empty', () => {
  assert.equal(cleanHabits(undefined), DEFAULT_HABITS);
  assert.deepEqual(cleanHabits([]), []);
  assert.equal(DEFAULT_HABITS.some((h) => /cold/i.test(h.title)), false);
});

test('push-ups reach older saves once, and stay removed after that', () => {
  const old: Habit[] = [{ id: 'h-sunlight', title: 'Sun', group: 'body' }, { id: 'h-reading', title: 'Read', group: 'mind' }];
  assert.deepEqual(withPushups(old, undefined).map((h) => h.id), ['h-sunlight', 'h-pushups', 'h-reading']);
  assert.equal(withPushups(old, 2), old);
  assert.equal(DEFAULT_HABITS.filter((h) => h.id === PUSHUPS.id).length, 1);
});
