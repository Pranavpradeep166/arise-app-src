// Lines from the System for low days: the "Feeling down" button, a missed day, or a hard session.
// Built in, so they work offline and without the Claude key. Pure logic, so it runs in the tests.

export type Mood = { missedYesterday: boolean; streak: number; level: number; hardLast: boolean; clearedDays: number };

const ANY = [
  'A low day is still a day. Do one small quest and let that be enough.',
  'You do not need to feel ready. You only need to start. Motivation follows movement.',
  'Every hunter has days like this. The ones who rise are the ones who show up anyway.',
  'Lower the bar, not the standard. Ten minutes still counts.',
  'You are not behind. You are exactly where your next rep starts.',
  'Feelings pass. The work you do today stays.',
  'Drink water, step into the light, then decide. Most fog lifts after the first step.',
  'Strength is built on days you did not feel strong.',
  'The System does not need your best today. It needs you to not quit.',
  'Rest is allowed. Giving up is not. Choose the smallest quest and clear it.',
  'Look how far you have come. The version of you from day one would be proud.',
  'Discipline is choosing what you want most over what you want now.',
  'One honest set, one page read, one glass of water. Small wins stack.',
  'You have survived every hard day so far. This one is no different.',
];

const MISSED = [
  'Yesterday is closed. Today is open. One cleared day puts you back on the path.',
  'Missing a day is human. Missing two is a choice. Make today the comeback.',
  'The penalty quest is not punishment. It is your way back in. Clear it and move on.',
];

const STREAK = (n: number) => [
  `${n} days in a row. You built that. Protect it with one small quest today.`,
  `Your ${n}-day streak is proof you can do hard things. Today only asks for one more.`,
];

const HARD = [
  'The last session was hard. That is how you know it worked. Today, go lighter and stay consistent.',
  'Hard days build the base that easy days stand on. Recover well and come back.',
];

const PROGRESS = (days: number, level: number) => [
  `You have cleared ${days} days and reached level ${level}. That is not luck. That is you.`,
];

/** Lines that fit how things are going, most relevant first. */
export function linesFor(m: Mood): string[] {
  return [
    ...(m.missedYesterday ? MISSED : []),
    ...(m.hardLast ? HARD : []),
    ...(m.streak >= 2 ? STREAK(m.streak) : []),
    ...(m.clearedDays >= 5 ? PROGRESS(m.clearedDays, m.level) : []),
    ...ANY,
  ];
}

/** A different line each tap; `n` is how many times the button was pressed. Context lines come up first. */
export function pickLine(m: Mood, n: number, seed = 0) {
  const lines = linesFor(m);
  const ctx = lines.length - ANY.length;
  if (n < ctx) return lines[n];
  return ANY[(n - ctx + seed) % ANY.length];
}

/** One steady line for the day (missed day or hard session), the same all day. */
export function dayLine(m: Mood, today: string) {
  const pool = m.missedYesterday ? MISSED : m.hardLast ? HARD : ANY;
  const n = [...today].reduce((a, c) => a + c.charCodeAt(0), 0);
  return pool[n % pool.length];
}

export const HELP_LINE = 'If the low feeling stays for weeks, talk to someone you trust or a doctor. In India you can call Tele-MANAS on 14416, free, any time.';
