/// <reference types="node" />
// Emergency quests, feat titles, job classes and encouragement lines. Run with `npm test`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from '../src/lib/game';
import { EMERGENCY_FROM, EMERGENCY_UNTIL, emergencyFor, emergencyState } from '../src/lib/emergency';
import { FeatFacts, earnedFeats, jobClass } from '../src/lib/feats';
import { dayLine, linesFor, pickLine } from '../src/lib/encourage';

test('emergency quests: about 3 days a week, always between 8:30 AM and 1:45 PM, double XP', () => {
  let n = 0;
  for (let i = 0; i < 700; i++) {
    const e = emergencyFor(addDays('2026-01-05', i), 'device-abc123');
    if (!e) continue;
    n++;
    assert.ok(e.opens >= EMERGENCY_FROM && e.closes <= EMERGENCY_UNTIL, `${e.opens}-${e.closes}`);
    assert.ok(e.quest.xp >= 30 && e.quest.xp % 2 === 0);
    assert.equal(e.quest.kind, 'mind'); // a bonus: never needed to clear the day
  }
  assert.ok(n > 250 && n < 350, String(n));
  // Same answer on every reload, different for another phone.
  assert.deepEqual(emergencyFor('2026-12-07', 'a1b2c3d4'), emergencyFor('2026-12-07', 'a1b2c3d4'));
});

test('emergency state: hidden until it opens, then open for 90 minutes', () => {
  const e = { quest: {} as never, opens: 600, closes: 690, date: '2026-12-07' };
  assert.equal(emergencyState(e, 599), 'hidden');
  assert.equal(emergencyState(e, 600), 'open');
  assert.equal(emergencyState(e, 690), 'expired');
});

const facts = (o: Partial<FeatFacts> = {}): FeatFacts => ({
  legDays: 0, dsaDays: 0, designDone: 0, designTotal: 5, bestHabitStreak: 0, emergencies: 0, records: 0, bestStreak: 0, ...o,
});

test('feat titles unlock at their goals', () => {
  assert.deepEqual(earnedFeats(facts()), []);
  assert.deepEqual(earnedFeats(facts({ legDays: 30, dsaDays: 49 })), ['Iron Body']);
  assert.ok(earnedFeats(facts({ dsaDays: 50, designDone: 5 })).includes('Code Hunter'));
  assert.ok(earnedFeats(facts({ designDone: 5 })).includes('Architect'));
});

test('job class: Novice before level 10, then top stat, or a hybrid when the top two are close', () => {
  const xp = { STR: 1000, AGI: 0, VIT: 200, DIS: 300, INT: 900 };
  assert.equal(jobClass(xp, 9).name, 'Novice');
  assert.equal(jobClass(xp, 10).name, 'Spellblade');
  assert.equal(jobClass({ ...xp, INT: 400 }, 10).name, 'Warrior');
  assert.equal(jobClass({ STR: 0, AGI: 0, VIT: 0, DIS: 0, INT: 0 }, 20).name, 'Novice');
});

test('encouragement: context lines first, then a rotating pool', () => {
  const m = { missedYesterday: true, streak: 0, level: 3, hardLast: false, clearedDays: 2 };
  assert.match(pickLine(m, 0), /Yesterday is closed/);
  assert.notEqual(pickLine(m, 5), pickLine(m, 6));
  assert.ok(linesFor({ ...m, missedYesterday: false, streak: 4 }).some((l) => l.includes('4 days in a row')));
  assert.equal(dayLine(m, '2026-12-07'), dayLine(m, '2026-12-07'));
});
