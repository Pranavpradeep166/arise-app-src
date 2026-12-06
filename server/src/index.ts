// ARISE push server: a Cloudflare Worker that stores the phone's push subscription with its
// reminder schedule, and every minute sends whatever is due in the phone's own time zone.
// All subscriptions live in ONE KV key, so each cron tick is a single KV read (free tier safe).
import { buildPushHTTPRequest } from '@pushforge/builder';
import Anthropic from '@anthropic-ai/sdk';
import { MODELS, ModelChoice, takeQuota, writeSystemMessage } from './ai';

export interface Env {
  SUBS: KVNamespace;
  VAPID_PRIVATE_JWK: string; // secret: `wrangler secret put VAPID_PRIVATE_JWK`
  ALLOWED_ORIGINS: string; // the app's origins, comma-separated
  ANTHROPIC_API_KEY?: string; // secret: `wrangler secret put ANTHROPIC_API_KEY`
}

/** One repeating reminder. Days are JS weekdays (0 = Sunday), time is local "HH:MM".
 *  With `date` (local "YYYY-MM-DD") it fires only on that day: used for "test in 2 minutes". */
export type Job = { days: number[]; time: string; title: string; body: string; tag: string; urgent?: boolean; date?: string };
type Sub = { endpoint: string; keys: { p256dh: string; auth: string } };
type Entry = { sub: Sub; jobs: Job[]; tz: string; updated: number };

const KEY = 'subs';
const MAX_SUBS = 10; // a personal app: a phone or two, plus a few stale ones
const MAX_JOBS = 30;
const CONTACT = 'https://arise-app.arise-push.workers.dev/';

const load = async (env: Env) => ((await env.SUBS.get(KEY, 'json')) as Entry[] | null) ?? [];
const save = (env: Env, list: Entry[]) => env.SUBS.put(KEY, JSON.stringify(list));

/** Weekday and "HH:MM" for an instant in a time zone. */
export function localSlot(at: Date, tz: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .formatToParts(at)
    .reduce<Record<string, string>>((o, p) => ((o[p.type] = p.value), o), {});
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  return { day, time: `${parts.hour}:${parts.minute}`, date: `${parts.year}-${parts.month}-${parts.day}` };
}

export const dueJobs = (e: Entry, at: Date) => {
  const { day, time, date } = localSlot(at, e.tz);
  return e.jobs.filter((j) => j.time === time && j.days.includes(day) && (!j.date || j.date === date));
};

async function send(env: Env, sub: Sub, job: Pick<Job, 'title' | 'body' | 'tag' | 'urgent'>) {
  const { endpoint, headers, body } = await buildPushHTTPRequest({
    privateJWK: env.VAPID_PRIVATE_JWK,
    subscription: sub,
    message: {
      // The wake-up call opens the wake-up scene.
      payload: { title: job.title, body: job.body, tag: job.tag, url: job.tag === 'wake' || job.tag === 'trial' ? './?awaken=1' : './' },
      adminContact: CONTACT,
      // A reminder that arrives an hour late is worse than none, so expire it after 15 minutes.
      // No Topic header: Apple's push service rejects it (400 BadWebPushTopic). The notification tag does the replacing.
      options: { ttl: 900, urgency: job.urgent ? 'high' : 'normal' },
    },
  });
  return fetch(endpoint, { method: 'POST', headers, body });
}

function validEntry(x: any): Entry | string {
  const sub = x?.subscription;
  if (typeof sub?.endpoint !== 'string' || !/^https:\/\//.test(sub.endpoint)) return 'Missing subscription';
  if (typeof sub.keys?.p256dh !== 'string' || typeof sub.keys?.auth !== 'string') return 'Missing subscription keys';
  const tz = typeof x.tz === 'string' ? x.tz : 'Asia/Calcutta';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    return 'Unknown time zone';
  }
  const jobs = Array.isArray(x.jobs) ? x.jobs : [];
  if (jobs.length > MAX_JOBS) return 'Too many reminders';
  const clean: Job[] = [];
  for (const j of jobs) {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(j?.time) || !Array.isArray(j.days)) return 'Bad reminder';
    clean.push({
      days: j.days.filter((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6),
      time: j.time,
      title: String(j.title ?? 'ARISE').slice(0, 80),
      body: String(j.body ?? '').slice(0, 200),
      tag: String(j.tag ?? 'arise').slice(0, 32),
      urgent: !!j.urgent,
      ...(typeof j.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(j.date) ? { date: j.date } : {}),
    });
  }
  return { sub: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }, jobs: clean, tz, updated: Date.now() };
}

async function handleAi(env: Env, input: any): Promise<[number, unknown]> {
  if (!env.ANTHROPIC_API_KEY) return [503, { error: 'Claude is not set up on the server' }];
  const kind = input?.kind;
  const model: ModelChoice = input?.model === 'sonnet' ? 'sonnet' : 'haiku';
  const device = typeof input?.device === 'string' ? input.device.slice(0, 64) : '';
  if (kind !== 'briefing' && kind !== 'verdict' && kind !== 'lift') return [400, { error: 'Unknown kind' }];
  if (!/^[a-z0-9-]{8,64}$/i.test(device)) return [400, { error: 'Missing device id' }];
  const today = new Date().toISOString().slice(0, 10);
  const limited = await takeQuota(env.SUBS, device, model, today);
  if (limited) return [429, { error: limited }];
  try {
    const out = await writeSystemMessage(env.ANTHROPIC_API_KEY, model, kind, input.facts ?? {});
    return out ? [200, { ok: true, ...out.reply, model: MODELS[model] }] : [502, { error: 'No usable reply' }];
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return [429, { error: 'Claude is busy, try later' }];
    if (err instanceof Anthropic.APIConnectionError) return [502, { error: 'Could not reach Claude' }];
    if (err instanceof Anthropic.AuthenticationError) return [503, { error: 'The server’s Claude key is not valid' }];
    if (err instanceof Anthropic.APIError) return [502, { error: `Claude error ${err.status ?? ''}`.trim() }];
    return [500, { error: 'Server error' }];
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = req.headers.get('Origin') ?? '';
    const path = new URL(req.url).pathname;
    // The phone app (Expo Go) sends no Origin; browsers always do. Spend is capped by daily limits either way.
    const origins = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim());
    const allowed = origins.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin) || (!origin && path === '/ai');
    const cors = {
      'Access-Control-Allow-Origin': allowed && origin ? origin : origins[0],
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      Vary: 'Origin',
    };
    const reply = (status: number, data: unknown) =>
      new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method === 'GET' && path === '/') return reply(200, { ok: true, service: 'arise-push' });
    if (req.method !== 'POST') return reply(405, { error: 'POST only' });
    if (!allowed) return reply(403, { error: 'Unknown origin' });

    let input: any;
    try {
      input = await req.json();
    } catch {
      return reply(400, { error: 'Send JSON' });
    }

    if (path === '/ai') return reply(...(await handleAi(env, input)));

    if (path === '/unsubscribe') {
      const list = await load(env);
      await save(env, list.filter((e) => e.sub.endpoint !== input?.endpoint));
      return reply(200, { ok: true });
    }

    const entry = validEntry(input);
    if (typeof entry === 'string') return reply(400, { error: entry });

    if (path === '/subscribe') {
      const list = (await load(env)).filter((e) => e.sub.endpoint !== entry.sub.endpoint);
      list.push(entry);
      list.sort((a, b) => b.updated - a.updated);
      await save(env, list.slice(0, MAX_SUBS));
      return reply(200, { ok: true, reminders: entry.jobs.length });
    }

    if (path === '/test') {
      const res = await send(env, entry.sub, { title: 'ARISE', body: 'Notifications are on. The System will reach you here.', tag: 'test' });
      console.log('test push', res.status, res.ok ? '' : await res.clone().text().catch(() => ''));
      return reply(res.ok ? 200 : 502, { ok: res.ok, status: res.status });
    }

    return reply(404, { error: 'Not found' });
  },

  async scheduled(event: ScheduledController, env: Env): Promise<void> {
    const at = new Date(event.scheduledTime); // the minute this tick was meant for, even if it runs late
    const list = await load(env);
    const gone = new Set<string>();
    await Promise.all(
      list.flatMap((e) =>
        dueJobs(e, at).map(async (job) => {
          const res = await send(env, e.sub, job).catch((err) => (console.log('push failed', job.tag, String(err)), null));
          if (res) console.log('push', job.tag, res.status, res.ok ? '' : await res.text().catch(() => ''));
          if (res && (res.status === 404 || res.status === 410)) gone.add(e.sub.endpoint); // subscription expired
        }),
      ),
    );
    if (gone.size) await save(env, list.filter((e) => !gone.has(e.sub.endpoint)));
  },
};
