/// <reference types="node" />
// Muscle points from completed workouts. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { muscleLevel, muscleScores, musclesOf, musclesOfTask } from '../src/lib/muscles';

test('focus labels map to muscles, with the first named as the main one', () => {
  assert.deepEqual(musclesOf('Upper chest'), { chest: 1 });
  assert.deepEqual(musclesOf('Glutes & hamstrings'), { glutes: 1, hamstrings: 0.6 });
  assert.deepEqual(musclesOf('Lats & biceps'), { back: 1, biceps: 0.6 });
  assert.deepEqual(musclesOf('Side delts'), { shoulders: 1 });
  assert.deepEqual(musclesOfTask('30 push-ups, any sets'), { chest: 1, triceps: 0.6, shoulders: 0.4 });
});

test('levels: 100 points for level 2, then 200 more, then 300 more', () => {
  assert.equal(muscleLevel(0).level, 1);
  assert.equal(muscleLevel(100).level, 2);
  assert.equal(muscleLevel(299).level, 2);
  assert.equal(muscleLevel(300).level, 3);
});

test('a completed exercise scores its planned sets, or the sets you logged', () => {
  const by = (s: ReturnType<typeof muscleScores>, k: string) => s.find((x) => x.key === k)!;
  const planned = muscleScores({ done: { '2026-12-07': ['ex-incline-dumbbell-press'] }, lifts: {}, extras: [], today: '2026-12-07' });
  assert.equal(by(planned, 'chest').points, 30); // 3 planned sets
  assert.equal(by(planned, 'chest').weekSets, 3);
  const logged = muscleScores({
    done: { '2026-12-07': ['ex-incline-dumbbell-press'] },
    lifts: { 'ex-incline-dumbbell-press': [{ date: '2026-12-07', sets: [{}, {}, {}, {}] }] },
    extras: [{ date: '2026-11-01', title: '30 push-ups, any sets' }],
    today: '2026-12-07',
  });
  assert.equal(by(logged, 'chest').points, 60); // 4 logged sets + push-ups as 2 sets
  assert.equal(by(logged, 'chest').weekSets, 4); // the push-ups were weeks ago
});
