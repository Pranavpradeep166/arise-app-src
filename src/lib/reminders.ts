// Local reminders ("alarms") via expo-notifications. Scheduled on-device, so they work in Expo Go
// and with no server. They follow the phone's notification settings (silent mode, Focus).
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export type Time = { hour: number; minute: number };
export type Reminders = {
  wake: { on: boolean; time: Time };
  workout: { on: boolean; time: Time };
  meals: { on: boolean; times: Time[] };
  sleep: { on: boolean; time: Time };
  weighIn: { on: boolean; time: Time };
};

export const DEFAULT_REMINDERS: Reminders = {
  wake: { on: false, time: { hour: 5, minute: 0 } },
  workout: { on: false, time: { hour: 18, minute: 0 } },
  meals: {
    on: false,
    times: [
      { hour: 8, minute: 0 },
      { hour: 13, minute: 0 },
      { hour: 17, minute: 0 },
      { hour: 20, minute: 30 },
    ],
  },
  sleep: { on: false, time: { hour: 22, minute: 30 } },
  weighIn: { on: false, time: { hour: 7, minute: 30 } },
};

/** Local (on-device) notifications. On the web, reminders go through Web Push instead (see webpush.ts). */
export const supported = Platform.OS !== 'web';

export const formatTime = ({ hour, minute }: Time) =>
  new Date(2000, 0, 1, hour, minute).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export function shiftTime(t: Time, minutes: number): Time {
  const total = (((t.hour * 60 + t.minute + minutes) % 1440) + 1440) % 1440;
  return { hour: Math.floor(total / 60), minute: total % 60 };
}

/** Show reminders as banners even when ARISE is open. Call once at startup. */
export function initNotifications() {
  if (!supported) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

export async function ensurePermission(): Promise<'granted' | 'denied'> {
  if (!supported) return 'denied';
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return 'granted';
  if (!current.canAskAgain) return 'denied';
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted ? 'granted' : 'denied';
}

const daily = (t: Time): Notifications.NotificationTriggerInput => ({
  type: Notifications.SchedulableTriggerInputTypes.DAILY,
  hour: t.hour,
  minute: t.minute,
});

const WAKE = { title: 'Wake up, Hunter', body: 'A new day of quests is ready. Get up and claim it.' };
const WORKOUT = { title: 'Training today', body: 'Your next session is waiting. Clear it for XP.' };
const SLEEP = { title: 'Wind down', body: 'Lights out soon. 8 hours of sleep earns VIT.' };
const WEIGH = { title: 'Weigh in', body: 'Before food. The System uses your trend to set calories.' };
const MEAL_LINES = ['Breakfast. Start the protein count.', 'Lunch. Hit a protein source.', 'Snack. Shake, eggs or curd.', 'Dinner. Close out your fuel quest.'];

/** Replaces every scheduled ARISE reminder with the current settings. Returns how many were scheduled. */
const MON_SAT = [1, 2, 3, 4, 5, 6];

/** `weekdays` are the training days (JS weekdays, 0 = Sunday) for the workout reminder. */
export async function applyReminders(r: Reminders, weekdays: number[] = MON_SAT): Promise<number> {
  if (!supported) return 0;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const jobs: Notifications.NotificationRequestInput[] = [];

  if (r.wake.on) jobs.push({ content: { ...WAKE, sound: true }, trigger: daily(r.wake.time) });
  if (r.workout.on) {
    for (const jsDay of weekdays) {
      jobs.push({
        content: { ...WORKOUT, sound: true },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: jsDay + 1, // expo: 1 = Sunday
          hour: r.workout.time.hour,
          minute: r.workout.time.minute,
        },
      });
    }
  }
  if (r.meals.on) {
    r.meals.times.forEach((t, i) =>
      jobs.push({ content: { title: 'Fuel quest', body: MEAL_LINES[i] ?? 'Time to eat.', sound: true }, trigger: daily(t) }),
    );
  }
  if (r.sleep.on) {
    jobs.push({ content: { ...SLEEP, sound: true }, trigger: daily(r.sleep.time) });
  }
  if (r.weighIn.on) {
    jobs.push({
      content: { ...WEIGH, sound: true },
      trigger: daily(r.weighIn.time),
    });
  }

  await Promise.all(jobs.map((j) => Notifications.scheduleNotificationAsync(j)));
  return jobs.length;
}

/** The same reminders as a plain schedule for the push server. Days are JS weekdays (0 = Sunday). */
export type PushJob = { days: number[]; time: string; title: string; body: string; tag: string; urgent?: boolean };
const hhmm = (t: Time) => `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`;
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

export function pushJobs(r: Reminders, weekdays: number[] = MON_SAT): PushJob[] {
  const jobs: PushJob[] = [];
  if (r.wake.on) jobs.push({ days: EVERY_DAY, time: hhmm(r.wake.time), ...WAKE, tag: 'wake', urgent: true });
  if (r.workout.on) jobs.push({ days: weekdays, time: hhmm(r.workout.time), ...WORKOUT, tag: 'workout' });
  if (r.meals.on)
    r.meals.times.forEach((t, i) =>
      jobs.push({ days: EVERY_DAY, time: hhmm(t), title: 'Fuel quest', body: MEAL_LINES[i] ?? 'Time to eat.', tag: `meal${i}` }),
    );
  if (r.sleep.on) jobs.push({ days: EVERY_DAY, time: hhmm(r.sleep.time), ...SLEEP, tag: 'sleep' });
  if (r.weighIn.on) jobs.push({ days: EVERY_DAY, time: hhmm(r.weighIn.time), ...WEIGH, tag: 'weigh' });
  return jobs;
}

/** A one-off wake-up call a couple of minutes from now, to check that scheduled reminders reach the phone. */
export function trialJob(now: Date = new Date(), minutes = 2): PushJob & { date: string } {
  const at = new Date(now.getTime() + minutes * 60_000);
  const date = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
  return {
    days: [at.getDay()],
    time: hhmm({ hour: at.getHours(), minute: at.getMinutes() }),
    date,
    title: WAKE.title,
    body: 'Test wake-up call. Your scheduled reminders reach this phone.',
    tag: 'trial',
    urgent: true,
  };
}

/** On-device version of the trial: one notification in `minutes` minutes. Doesn't touch your other reminders. */
export async function scheduleTrial(minutes = 2) {
  await Notifications.scheduleNotificationAsync({
    content: { title: WAKE.title, body: 'Test wake-up call. Your reminders reach this phone.', sound: true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: minutes * 60 },
  });
}
