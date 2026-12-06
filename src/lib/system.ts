// Claude-written System messages. The app builds the facts (no name, nothing that identifies you) and the
// server asks Claude to word them. Any failure returns null, and the app keeps its own templated lines.
import { SERVER } from './server';

export type AiModel = 'haiku' | 'sonnet';
export type AiSettings = { on: boolean; model: AiModel; device: string };
export type SystemText = { headline: string; lines: string[]; tip: string; by: string };
export type Briefing = SystemText & { date: string };

export const AI_MODEL_LABEL: Record<AiModel, string> = { haiku: 'Claude Haiku', sonnet: 'Claude Sonnet' };

/** A random id so the server can apply its per-phone daily limit. Not tied to you. */
export const newDeviceId = () =>
  Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 8)).join('-');

export const DEFAULT_AI: AiSettings = { on: true, model: 'haiku', device: '' };

export async function askSystem(ai: AiSettings, kind: 'briefing' | 'verdict' | 'lift', facts: unknown): Promise<SystemText | null> {
  if (!ai.on || !ai.device) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  try {
    const res = await fetch(`${SERVER}/ai`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, model: ai.model, device: ai.device, facts }),
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const j = await res.json();
    if (typeof j?.headline !== 'string' || !Array.isArray(j.lines)) return null;
    return {
      headline: j.headline,
      lines: j.lines.filter((l: unknown) => typeof l === 'string'),
      tip: typeof j.tip === 'string' ? j.tip : '',
      by: AI_MODEL_LABEL[ai.model],
    };
  } catch {
    return null; // offline, timeout, or server error: keep the app's own lines
  } finally {
    clearTimeout(timer);
  }
}
