// Claude writes the System's lines: the weekly weigh-in verdict and a daily briefing with one tip.
// The app sends only game facts (no name, no account). Numbers come from the app; Claude only words them.
// Spend is capped by a daily limit per device and for the whole server, stored in one KV key per day.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

export const MODELS = { haiku: 'claude-haiku-5-5', sonnet: 'claude-sonnet-5-5' } as const;
export type ModelChoice = keyof typeof MODELS;

// Limits. A briefing and a verdict a day per device is ~8 calls a week; these leave room for retries.
export const LIMITS = { perDevice: 6, total: 60, sonnetTotal: 15 };

const Reply = z.object({
  headline: z.string().describe('2 to 6 words, ends with a full stop'),
  lines: z.array(z.string()).describe('1 or 2 short sentences, each under 25 words'),
  tip: z.string().describe('one concrete action for today, under 20 words; empty string for a verdict'),
});
export type AiReply = z.infer<typeof Reply>;

const SYSTEM = `You are the System inside ARISE, a fitness game where the user is a "Hunter" who levels up by clearing daily quests.

Voice: a cold, terse game interface. Second person. Short declarative sentences. Commanding but never cruel. No emoji, no markdown, no exclamation marks.

Rules:
- Use only the facts in the message. Never invent numbers, exercises, dates or history.
- Do not restate numbers the app already shows unless they make the point.
- Talk about behaviour (training, eating, sleep, consistency), never about how the body looks.
- No medical advice. If a fact suggests pain, illness or very fast weight change, tell them to ease off and check with a professional.
- Match the goal: on fat loss or recomp, a lower weight is progress; on build muscle or strength, a higher weight within pace is progress.

Kinds of message:
- "briefing": the start of the day. headline sets the tone for today; lines say what matters today given the facts; tip is one concrete thing to do today that fits the facts (for example, a cue for the main lift, an easier day after hard sessions, or getting protein in early).
- "verdict": the weekly weigh-in judgement. The app already decided the verdict ("tone"); write the headline and lines to fit that tone and the goal. tip is an empty string.
- "lift": the Hunter tapped "Feeling down". Here the voice softens: still the System, still short, but warm and steady, never cold or harsh. headline is calm and encouraging. lines acknowledge that low days happen, point to something real they have done (only from the facts), and give one very small next step. tip is an empty string. Never guilt them about missed days. If the facts are thin, keep it general rather than inventing anything.`;

type Day = { total: number; sonnet: number; devices: Record<string, number> };

/** Counts one call against today's limits. Returns an error message when a limit is reached. */
export async function takeQuota(kv: KVNamespace, device: string, model: ModelChoice, today: string) {
  const key = `ai:${today}`;
  const day = ((await kv.get(key, 'json')) as Day | null) ?? { total: 0, sonnet: 0, devices: {} };
  if (day.total >= LIMITS.total) return 'Daily limit reached for the server';
  if ((day.devices[device] ?? 0) >= LIMITS.perDevice) return 'Daily limit reached for this phone';
  if (model === 'sonnet' && day.sonnet >= LIMITS.sonnetTotal) return 'Daily Sonnet limit reached';
  day.total++;
  if (model === 'sonnet') day.sonnet++;
  day.devices[device] = (day.devices[device] ?? 0) + 1;
  await kv.put(key, JSON.stringify(day), { expirationTtl: 3 * 86_400 });
  return null;
}

/** Asks Claude for one System message. Returns null on a refusal or an unusable answer, so the app keeps its own lines. */
export async function writeSystemMessage(apiKey: string, model: ModelChoice, kind: 'briefing' | 'verdict' | 'lift', facts: unknown) {
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 20_000 });
  const response = await client.beta.messages.parse({
    model: MODELS[model],
    max_tokens: 2000,
    // Short copy: low effort keeps it fast and cheap.
    output_config: { effort: 'low', format: betaZodOutputFormat(Reply) },
    // Sonnet 5.5 can decline in rare cases; let the API retry on its own fallback model.
    ...(model === 'sonnet' ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    system: SYSTEM,
    messages: [{ role: 'user', content: `Kind: ${kind}\nFacts (JSON):\n${JSON.stringify(facts).slice(0, 4000)}` }],
  });
  if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens') return null;
  const out = response.parsed_output;
  if (!out || !out.headline.trim() || !out.lines.length) return null;
  return {
    reply: {
      headline: out.headline.trim().slice(0, 80),
      lines: out.lines.slice(0, 2).map((l) => l.trim().slice(0, 220)),
      tip: kind === 'briefing' ? out.tip.trim().slice(0, 160) : '',
    },
    usage: { input: response.usage.input_tokens, output: response.usage.output_tokens, model: response.model },
  };
}
