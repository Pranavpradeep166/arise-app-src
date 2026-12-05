// INT: a skill path for a full-stack (Node.js + React) developer aiming at top companies.
// Ranked by how much each skill moves hiring decisions in 2025–26: interview gates first
// (DSA, TypeScript depth, system design), then the stack itself, then the multipliers (AI, cloud, testing).
// Like the workout queue, progress is read from completed quests, so a missed day just waits for you.

import { Quest } from './quests';

export type SkillId = 'dsa' | 'ts' | 'design' | 'react' | 'node' | 'db' | 'ai' | 'devops' | 'testing' | 'perf';

export type Skill = {
  id: SkillId;
  name: string;
  why: string; // why it matters for getting hired
  topics: string[]; // one 45-minute focus block each (for DSA: one pattern per day)
  milestone: string; // the Sunday build that proves it
};

export const SKILLS: Skill[] = [
  {
    id: 'dsa',
    name: 'Data Structures & Algorithms',
    why: 'Still the first technical gate at big tech, alongside newer AI-assisted rounds.',
    topics: [
      'Arrays & hashing',
      'Two pointers',
      'Sliding window',
      'Stacks',
      'Binary search',
      'Linked lists',
      'Trees: DFS & BFS',
      'Heaps & top-k',
      'Graphs: BFS, DFS, topological sort',
      'Intervals',
      'Backtracking',
      '1-D dynamic programming',
      '2-D dynamic programming',
      'Greedy',
      'Tries',
    ],
    milestone: 'Timed mock interview: 2 medium problems in 45 minutes, explaining your approach out loud',
  },
  {
    id: 'ts',
    name: 'TypeScript Depth',
    why: 'The default language for React and Node roles; seniors are expected to type APIs well.',
    topics: [
      'Narrowing, unions and discriminated unions',
      'Generics and constraints',
      'Mapped, conditional and template literal types',
      'Utility types and satisfies',
      'Typing React props, hooks and context',
      'Runtime validation with Zod at API boundaries',
    ],
    milestone: 'Build a fully typed API client: generic fetch wrapper, Zod-validated responses, no any',
  },
  {
    id: 'design',
    name: 'System Design',
    why: 'Decides your level in senior loops; AI and RAG systems now show up in design rounds too.',
    topics: [
      'Requirements, estimates and APIs',
      'Load balancing and horizontal scaling',
      'Caching layers and invalidation',
      'SQL vs NoSQL, sharding and replication',
      'Queues, pub/sub and async workers',
      'Rate limiting and idempotency',
      'Design a URL shortener end to end',
      'Design a chat app or news feed',
    ],
    milestone: 'Write a one-page design doc for a real-time notifications service, with a diagram and trade-offs',
  },
  {
    id: 'react',
    name: 'React & Next.js',
    why: 'React with Next.js and TypeScript is the most-requested frontend stack in full-stack postings.',
    topics: [
      'Rendering, reconciliation and keys',
      'Hooks in depth: effects, refs, custom hooks',
      'State: local, context, server state (TanStack Query)',
      'Next.js App Router and Server Components',
      'Server Actions, caching and revalidation',
      'Suspense, streaming and loading states',
      'Accessibility and forms',
    ],
    milestone: 'Ship a Next.js App Router page with Server Components, a Server Action and streaming',
  },
  {
    id: 'node',
    name: 'Node.js Backend',
    why: 'Node is the most-used web runtime; interviews probe the event loop, streams and API design.',
    topics: [
      'The event loop, microtasks and timers',
      'Streams and backpressure',
      'REST API design and error handling',
      'Auth: sessions, JWT, OAuth flows',
      'Background jobs and worker threads',
      'GraphQL or tRPC basics',
      'Logging, metrics and tracing',
    ],
    milestone: 'Build a REST API with auth, validation, pagination and a background job',
  },
  {
    id: 'db',
    name: 'Databases: Postgres & Redis',
    why: 'Postgres is the most-wanted database three years running; Redis caching is standard.',
    topics: [
      'SQL joins, aggregates and window functions',
      'Indexes and reading EXPLAIN ANALYZE',
      'Transactions and isolation levels',
      'Schema design and migrations',
      'Redis: caching patterns and TTLs',
      'ORMs (Prisma or Drizzle) and the N+1 problem',
    ],
    milestone: 'Profile a slow query, add the right index, and show the EXPLAIN before and after',
  },
  {
    id: 'ai',
    name: 'AI & LLM Integration',
    why: 'Companies now want engineers who can ship LLM features and work well with AI tools.',
    topics: [
      'Calling an LLM API and streaming responses',
      'Prompting and structured (JSON) output',
      'Tool use and function calling',
      'Embeddings, vector search and RAG',
      'Evals: testing LLM features',
      'Cost, latency and safety guardrails',
    ],
    milestone: 'Add a streamed AI feature to a project: RAG over your own docs, with a small eval set',
  },
  {
    id: 'devops',
    name: 'Cloud & DevOps',
    why: 'Docker, CI/CD and a major cloud are now baseline expectations for full-stack roles.',
    topics: [
      'Docker images, layers and multi-stage builds',
      'docker compose for local stacks',
      'CI/CD with GitHub Actions',
      'AWS core: IAM, S3, Lambda, RDS',
      'Environments, secrets and deploys',
    ],
    milestone: 'Containerise an app and deploy it from a GitHub Actions pipeline with tests',
  },
  {
    id: 'testing',
    name: 'Testing & Quality',
    why: 'Strong teams expect tested code; it also shows seniority in take-homes.',
    topics: [
      'Unit tests with Vitest or Jest',
      'React Testing Library',
      'API and integration tests',
      'End-to-end tests with Playwright',
    ],
    milestone: 'Add unit, integration and one Playwright test to a project, running in CI',
  },
  {
    id: 'perf',
    name: 'Performance & Security',
    why: 'Core Web Vitals and OWASP basics separate senior engineers in frontend and API rounds.',
    topics: [
      'Core Web Vitals and profiling',
      'Bundle size, code splitting and images',
      'OWASP top 10 for web apps',
      'CORS, CSRF, XSS and secure headers',
    ],
    milestone: 'Audit a page with Lighthouse, fix the top 3 issues, and note the before and after',
  },
];

export const SKILL_BY_ID = Object.fromEntries(SKILLS.map((s) => [s.id, s])) as Record<SkillId, Skill>;

/** Every focus block in order: the whole path except DSA, which runs daily on its own. */
const FOCUS = SKILLS.filter((s) => s.id !== 'dsa').flatMap((s) => s.topics.map((topic, i) => ({ skill: s.id, topic, i })));
export const FOCUS_TOTAL = FOCUS.length;

type Done = Record<string, string[]>;
const countDaysWith = (done: Done, id: string, before?: string) =>
  Object.entries(done).filter(([k, ids]) => (!before || k < before) && ids.includes(id)).length;

/** Progress so far, counted from completed quests. */
export function learningProgress(done: Done, before?: string) {
  return {
    focus: countDaysWith(done, 'int-focus', before),
    dsa: countDaysWith(done, 'int-dsa', before),
    milestones: countDaysWith(done, 'int-milestone', before),
  };
}

/** Where a focus count lands on the path. After the last skill it loops back for review. */
export function focusAt(n: number) {
  const f = FOCUS[n % FOCUS.length];
  return { ...f, lap: Math.floor(n / FOCUS.length), skillObj: SKILL_BY_ID[f.skill] };
}

/** Topics finished in each skill. */
export function skillProgress(done: Done) {
  const { focus, dsa } = learningProgress(done);
  const out = {} as Record<SkillId, { done: number; total: number }>;
  for (const s of SKILLS) out[s.id] = { done: 0, total: s.topics.length };
  out.dsa.done = Math.min(dsa, SKILL_BY_ID.dsa.topics.length * 4); // 4 rounds through the patterns
  out.dsa.total = SKILL_BY_ID.dsa.topics.length * 4;
  const capped = Math.min(focus, FOCUS.length);
  for (let i = 0; i < capped; i++) out[FOCUS[i].skill].done++;
  return out;
}

/**
 * Today's Mind quests. Kept small next to 6-day training: one DSA problem set and one 45-minute
 * focus block a day. Sunday (rest day) swaps the focus block for a 90-minute milestone build.
 */
export function mindQuests(done: Done, today: string, isSunday: boolean): Quest[] {
  const p = learningProgress(done, today);
  const dsa = SKILL_BY_ID.dsa.topics[p.dsa % SKILL_BY_ID.dsa.topics.length];
  const f = focusAt(p.focus);
  const quests: Quest[] = [
    {
      id: 'int-dsa',
      kind: 'mind',
      title: `Solve 1–2 problems: ${dsa}`,
      detail: 'Aim for one medium. Write the approach first, then code it, then state the time and space cost',
      stat: 'INT',
      xp: 20,
      focus: 'DSA',
    },
  ];
  if (isSunday) {
    quests.push({
      id: 'int-milestone',
      kind: 'mind',
      title: `Milestone: ${f.skillObj.name}`,
      detail: `90 min · ${f.skillObj.milestone}`,
      stat: 'INT',
      xp: 40,
      focus: 'Build',
    });
  } else {
    quests.push({
      id: 'int-focus',
      kind: 'mind',
      title: `Focus: ${f.topic}`,
      detail: `45 min, phone away · read the docs, then build a tiny example${f.lap ? ' · review lap' : ''}`,
      stat: 'INT',
      xp: 25,
      focus: f.skillObj.name,
    });
  }
  return quests;
}
