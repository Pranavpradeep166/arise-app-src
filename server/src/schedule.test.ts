/// <reference types="node" />
import assert from 'node:assert/strict';
import test from 'node:test';
import { dueJobs, localSlot } from './index';

test('5:00 AM in India is 23:30 UTC the day before', () => {
  const at = new Date('2026-12-06T23:30:00Z'); // Mon 7 Dec, 05:00 IST
  assert.deepEqual(localSlot(at, 'Asia/Calcutta'), { day: 1, time: '05:00', date: '2026-12-07' });
});

test('due jobs match weekday and minute in the phone time zone', () => {
  const entry = {
    sub: { endpoint: 'https://x', keys: { p256dh: 'a', auth: 'b' } },
    tz: 'Asia/Calcutta',
    updated: 0,
    jobs: [
      { days: [0, 1, 2, 3, 4, 5, 6], time: '05:00', title: 'Wake', body: '', tag: 'wake' },
      { days: [1, 2, 3, 4, 5, 6], time: '05:00', title: 'Workout', body: '', tag: 'workout' },
    ],
  };
  const sunday5am = new Date('2026-12-05T23:30:00Z'); // Sun 6 Dec, 05:00 IST
  assert.deepEqual(dueJobs(entry, sunday5am).map((j) => j.tag), ['wake']);
  const monday5am = new Date('2026-12-06T23:30:00Z');
  assert.deepEqual(dueJobs(entry, monday5am).map((j) => j.tag), ['wake', 'workout']);
  assert.equal(dueJobs(entry, new Date('2026-12-06T23:31:00Z')).length, 0);
});

test('a dated job fires only on its own day', () => {
  const entry = {
    sub: { endpoint: 'https://x', keys: { p256dh: 'a', auth: 'b' } },
    tz: 'Asia/Calcutta',
    updated: 0,
    jobs: [{ days: [0, 1, 2, 3, 4, 5, 6], time: '21:07', title: 'Test', body: '', tag: 'trial', date: '2026-12-06' }],
  };
  assert.equal(dueJobs(entry, new Date('2026-12-06T15:37:00Z')).length, 1); // Sun 6 Dec, 21:07 IST
  assert.equal(dueJobs(entry, new Date('2026-12-07T15:37:00Z')).length, 0); // a day later
});
