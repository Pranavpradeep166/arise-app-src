/// <reference types="node" />
// Motivation rules: login chest, streak freezes, rank trials, lift records. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, levelFromXp } from '../src/lib/game';
import {
  FREEZE_EMPTY,
  LOGIN_EMPTY,
  applyFreezes,
  chestReward,
  grantWeeklyFreeze,
  isRecord,
  openChest,
  parseScheme,
  stepRank,
  streakWithFreezes,
  suggestSets,
  trialProgress,
  TRIALS,
} from '../src/lib/progress';

const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

test('login chest: once a day, streak grows on consecutive days and restarts after a gap', () => {
  const a = openChest(LOGIN_EMPTY, '2026-12-01')!;
  assert.equal(a.state.streak, 1);
  assert.equal(openChest(a.state, '2026-12-01'), null);
  const b = openChest(a.state, '2026-12-02')!;
  assert.equal(b.state.streak, 2);
  const c = openChest(b.state, '2026-12-04')!;
  assert.equal(c.state.streak, 1);
  assert.equal(c.state.best, 2);
});

test('chest rewards: bigger on day 7 and day 30, with titles', () => {
  assert.equal(chestReward(1).xp, 10);
  assert.equal(chestReward(6).xp, 35);
  assert.deepEqual(chestReward(7), { day: 7, xp: 100, title: 'Early Riser', big: true });
  assert.equal(chestReward(8).xp, 10);
  assert.equal(chestReward(30).title, 'Vowkeeper');
  assert.equal(chestReward(30).xp, 300);
});

test('freezes: one a week, at most two banked', () => {
  let f = grantWeeklyFreeze(FREEZE_EMPTY, '2026-12-01'); // Tuesday
  assert.equal(f.count, 1);
  f = grantWeeklyFreeze(f, '2026-12-06'); // same week (Sunday)
  assert.equal(f.count, 1);
  f = grantWeeklyFreeze(grantWeeklyFreeze(f, '2026-12-08'), '2026-12-15');
  assert.equal(f.count, 2);
});

test('freezes bridge a missed day so the streak survives, and are not spent with no streak to save', () => {
  const cleared = new Set(['2026-12-01', '2026-12-02', '2026-12-04']);
  // 12-03 missed. Opening on 12-04: nothing to bridge yet (yesterday was missed but today is the 4th, cleared later).
  const f = applyFreezes({ ...FREEZE_EMPTY, count: 1 }, new Set(['2026-12-01', '2026-12-02']), '2026-12-04', '2026-12-01');
  assert.deepEqual(f.used, ['2026-12-03']);
  assert.equal(f.count, 0);
  assert.equal(streakWithFreezes(cleared, new Set(f.used), '2026-12-04'), 3);
  // Without a freeze the streak breaks.
  assert.equal(streakWithFreezes(cleared, new Set(), '2026-12-04'), 1);
  // Two missed days with one freeze: nothing is spent.
  const g = applyFreezes({ ...FREEZE_EMPTY, count: 1 }, new Set(['2026-12-01']), '2026-12-04', '2026-12-01');
  assert.equal(g.count, 1);
  // No streak before the gap: nothing is spent.
  const h = applyFreezes({ ...FREEZE_EMPTY, count: 2 }, new Set(), '2026-12-03', '2026-12-01');
  assert.equal(h.count, 2);
});

test('rank trials: open when the level reaches a rank, promote once cleared', () => {
  const levelD = 10;
  assert.equal(levelFromXp(0).level, 1);
  let r = stepRank({ earned: 'E', trialSince: null }, levelD, { cleared: new Set(), frozen: new Set(), prDates: [], today: '2026-12-01' });
  assert.deepEqual(r.state, { earned: 'E', trialSince: '2026-12-01' });
  const cleared = new Set(days('2026-12-01', 5));
  r = stepRank(r.state, levelD, { cleared, frozen: new Set(), prDates: [], today: '2026-12-05' });
  assert.equal(r.promoted, 'D');
  assert.deepEqual(r.state, { earned: 'D', trialSince: null });
  // Days cleared before the trial opened don't count.
  assert.equal(trialProgress(TRIALS.D, '2026-12-03', { cleared, frozen: new Set(), prDates: [], today: '2026-12-05' }), 3);
});

test('rank trials: a level far ahead opens the next trial right after a promotion', () => {
  const cleared = new Set(days('2026-12-01', 5));
  const r = stepRank({ earned: 'E', trialSince: '2026-12-01' }, 25, { cleared, frozen: new Set(), prDates: [], today: '2026-12-05' });
  assert.equal(r.promoted, 'D');
  assert.deepEqual(r.state, { earned: 'D', trialSince: '2026-12-05' });
});

test('records: beat every earlier session; the first log is only a baseline', () => {
  assert.equal(isRecord([], [{ kg: 60, reps: 8 }]), false);
  const earlier = [{ date: '2026-12-01', sets: [{ kg: 60, reps: 8 }] }];
  assert.equal(isRecord(earlier, [{ kg: 60, reps: 8 }]), false);
  assert.equal(isRecord(earlier, [{ kg: 60, reps: 9 }]), true);
  assert.equal(isRecord([{ date: 'x', sets: [{ kg: 0, reps: 12 }] }], [{ kg: 0, reps: 13 }]), true);
});

test('suggested sets follow the System mode', () => {
  assert.deepEqual(parseScheme('4 × 6–8 · rest 2 min'), { sets: 4, lo: 6, hi: 8 });
  const last = [{ kg: 60, reps: 8 }, { kg: 60, reps: 7 }, { kg: 60, reps: 6 }];
  assert.deepEqual(suggestSets(last, '3 × 6–8', 'progress').sets, [{ kg: 60, reps: 8 }, { kg: 60, reps: 8 }, { kg: 60, reps: 6 }]);
  assert.equal(suggestSets(last, '3 × 6–8', 'push').sets[0].kg, 62.5);
  const topped = [{ kg: 60, reps: 8 }, { kg: 60, reps: 8 }, { kg: 60, reps: 8 }];
  assert.equal(suggestSets(topped, '3 × 6–8', 'progress').sets[0].kg, 62.5);
  assert.equal(suggestSets(undefined, '3 × 6–8', 'base').sets.length, 3);
});
