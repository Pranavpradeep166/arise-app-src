// Web Push for the home-screen web app. The browser can't schedule notifications itself, so the
// schedule goes to a small server (server/) that sends each reminder at the right minute.
// On iPhone this needs iOS 16.4+ and ARISE opened from the Home Screen, not from Safari.
import { Platform } from 'react-native';
import { PushJob, Reminders, pushJobs, trialJob } from './reminders';

import { SERVER } from './server';
const VAPID_PUBLIC = 'BA2PLlu_kd9Qhi6JXNgYpVtQplI-d7Y4S1ZraXGIzr3i1_lcvXNoavaYIETx8O07r2h6PfLmRHlNfA_E7shhvu4';

export type PushState = 'unsupported' | 'needs-home-screen' | 'no-server' | 'denied' | 'off' | 'on';

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';
const standalone = () =>
  isWeb && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);
const isIOS = () => isWeb && /iPhone|iPad|iPod/.test(navigator.userAgent);

function keyBytes(b64url: string) {
  const b64 = (b64url + '='.repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function registration() {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

/** Where push stands on this device right now. */
export async function pushState(): Promise<PushState> {
  if (!isWeb) return 'unsupported';
  if (isIOS() && !standalone()) return 'needs-home-screen';
  if (!('PushManager' in window) || !('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported';
  if (!SERVER) return 'no-server';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

async function post(path: string, body: unknown) {
  const res = await fetch(SERVER + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`Push server said ${res.status}`);
  return res.json();
}

// One-off pushes the app adds on top of your reminders (Emergency Quests). Sent with every schedule update.
let extraJobs: (PushJob & { date: string })[] = [];
export const setExtraJobs = (jobs: (PushJob & { date: string })[]) => {
  extraJobs = jobs;
};

const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Calcutta';

/** Asks for permission (must run from a tap), subscribes, and sends the schedule. */
export async function enablePush(r: Reminders, weekdays?: number[]): Promise<PushState> {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
  const reg = (await registration()) ?? (await navigator.serviceWorker.register('sw.js'));
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC) }));
  await post('/subscribe', { subscription: sub.toJSON(), jobs: [...pushJobs(r, weekdays), ...extraJobs], tz: tz() });
  return 'on';
}

/** Sends the current schedule. Call after any reminder change; does nothing if push is off. */
export async function syncPush(r: Reminders, weekdays?: number[]): Promise<number | null> {
  if (!isWeb || !SERVER) return null;
  const sub = await (await registration())?.pushManager.getSubscription();
  if (!sub) return null;
  const jobs = [...pushJobs(r, weekdays), ...extraJobs];
  await post('/subscribe', { subscription: sub.toJSON(), jobs, tz: tz() });
  return jobs.length;
}

/** Adds a one-off wake-up call 2 minutes from now, sent by the server's schedule like a real reminder.
 *  Returns the time it will arrive. The next reminder change re-sends the schedule without it. */
export async function testScheduledPush(r: Reminders, weekdays?: number[]) {
  const sub = await (await registration())?.pushManager.getSubscription();
  if (!sub) throw new Error('Not subscribed');
  const trial = trialJob();
  await post('/subscribe', { subscription: sub.toJSON(), jobs: [...pushJobs(r, weekdays), ...extraJobs, trial], tz: tz() });
  return trial.time;
}

export async function testPush() {
  const sub = await (await registration())?.pushManager.getSubscription();
  if (!sub) throw new Error('Not subscribed');
  await post('/test', { subscription: sub.toJSON() });
}

export async function disablePush() {
  const sub = await (await registration())?.pushManager.getSubscription();
  if (!sub) return;
  await post('/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
  await sub.unsubscribe();
}
