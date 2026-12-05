// Music for the wake-up scene. On the web app it plays either the user's own song (kept on this phone in
// IndexedDB) or "System Awakening", an original track synthesised here with Web Audio, so there is no audio
// file and nothing copyrighted. Browsers only start sound after a tap, so play() reports whether it started.
import { Platform } from 'react-native';

const web = Platform.OS === 'web' && typeof window !== 'undefined';
const DB = 'arise-media';
const STORE = 'files';
const KEY = 'awaken';

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = fn(d.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result as T);
    req.onerror = () => reject(req.error);
  });
}

export type CustomTrack = { name: string; blob: Blob };

export const customTrack = (): Promise<CustomTrack | null> =>
  web ? idb<CustomTrack | undefined>('readonly', (s) => s.get(KEY)).then((t) => t ?? null).catch(() => null) : Promise.resolve(null);

export const saveCustomTrack = (file: File) => idb('readwrite', (s) => s.put({ name: file.name, blob: file } as CustomTrack, KEY));
export const clearCustomTrack = () => idb('readwrite', (s) => s.delete(KEY));

export type Player = { stop: () => void };

/** Starts the music. Resolves to null when the browser blocks it (play() again from a tap). */
export async function playAwaken(): Promise<Player | null> {
  if (!web) return null;
  const mine = await customTrack();
  if (mine) {
    const url = URL.createObjectURL(mine.blob);
    const el = new Audio(url);
    el.loop = true;
    try {
      await el.play();
    } catch {
      URL.revokeObjectURL(url);
      return null;
    }
    return {
      stop: () => {
        el.pause();
        URL.revokeObjectURL(url);
      },
    };
  }
  return synthTrack();
}

// ---------- "System Awakening": D minor, about 32 seconds a phrase, looped ----------

const D_MINOR = [293.66, 349.23, 440, 523.25, 587.33, 659.25, 698.46, 880]; // D4 F4 A4 C5 D5 E5 F5 A5
const PHRASE = 32;

async function synthTrack(): Promise<Player | null> {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();
  try {
    await ctx.resume();
  } catch {}
  if (ctx.state !== 'running') {
    ctx.close();
    return null;
  }

  const master = ctx.createGain();
  master.gain.setValueAtTime(0, ctx.currentTime);
  master.gain.linearRampToValueAtTime(0.8, ctx.currentTime + 3);
  master.connect(ctx.destination);

  // A short echo gives the bells space.
  const echo = ctx.createDelay(1);
  echo.delayTime.value = 0.36;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.38;
  const wet = ctx.createGain();
  wet.gain.value = 0.35;
  echo.connect(feedback).connect(echo);
  echo.connect(wet).connect(master);

  const nodes: AudioScheduledSourceNode[] = [];
  const track = <T extends AudioScheduledSourceNode>(n: T) => (nodes.push(n), n);

  // Drone: two detuned saws through a filter that slowly opens, like something powering up.
  const drone = ctx.createGain();
  drone.gain.value = 0.16;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 6;
  lp.connect(drone).connect(master);
  for (const cents of [-8, 8]) {
    const o = track(ctx.createOscillator());
    o.type = 'sawtooth';
    o.frequency.value = 73.42; // D2
    o.detune.value = cents;
    o.connect(lp);
    o.start();
  }

  const bell = (t: number, f: number, v = 0.12) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    g.connect(master);
    g.connect(echo);
    for (const [type, mult, amp] of [['triangle', 1, 1], ['sine', 2.01, 0.35]] as const) {
      const o = track(ctx.createOscillator());
      const og = ctx.createGain();
      og.gain.value = amp;
      o.type = type;
      o.frequency.value = f * mult;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + 1.7);
    }
  };

  const pulse = (t: number, v = 0.5) => {
    const o = track(ctx.createOscillator());
    const g = ctx.createGain();
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(34, t + 0.35);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.5);
  };

  const riser = (t: number, len: number) => {
    const buf = ctx.createBuffer(1, ctx.sampleRate * len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = track(ctx.createBufferSource());
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 4;
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(6000, t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + len);
    src.connect(bp).connect(g).connect(master);
    src.start(t);
    src.stop(t + len);
  };

  const pad = (t: number, len: number) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.07, t + 1.5);
    g.gain.setValueAtTime(0.07, t + len - 2);
    g.gain.linearRampToValueAtTime(0, t + len);
    g.connect(master);
    for (const f of [146.83, 220, 349.23]) {
      // D3 A3 F4
      const o = track(ctx.createOscillator());
      o.type = 'triangle';
      o.frequency.value = f;
      o.connect(g);
      o.start(t);
      o.stop(t + len);
    }
  };

  const phrase = (t0: number, first: boolean) => {
    lp.frequency.setValueAtTime(first ? 160 : 900, t0);
    lp.frequency.exponentialRampToValueAtTime(1600, t0 + 14);
    lp.frequency.exponentialRampToValueAtTime(700, t0 + PHRASE);
    // Heartbeat that speeds up towards the rise.
    for (let t = 0, gap = 1.3; t < 15; t += gap, gap = Math.max(0.55, gap * 0.92)) pulse(t0 + t, 0.35 + t / 40);
    // Bells climb the scale, then cascade.
    for (let i = 0; i < 24; i++) bell(t0 + 5 + i * 0.4, D_MINOR[(i * 3) % 8] * (i > 15 ? 2 : 1), 0.06 + i * 0.003);
    riser(t0 + 14, 4);
    pulse(t0 + 18, 0.9); // the impact
    pad(t0 + 18, PHRASE - 18);
    for (let i = 0; i < 26; i++) bell(t0 + 18.5 + i * 0.5, D_MINOR[[4, 2, 1, 0, 4, 6, 5, 2][i % 8]], 0.08);
  };

  let next = ctx.currentTime + 0.1;
  phrase(next, true);
  next += PHRASE;
  const timer = setInterval(() => {
    if (ctx.currentTime > next - 4) {
      phrase(next, false);
      next += PHRASE;
    }
  }, 1000);

  return {
    stop: () => {
      clearInterval(timer);
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
      setTimeout(() => {
        nodes.forEach((n) => {
          try {
            n.stop();
          } catch {}
        });
        ctx.close();
      }, 700);
    },
  };
}
