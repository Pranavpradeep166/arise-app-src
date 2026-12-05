// Local reminders ("alarms") via expo-notifications. Scheduled on-device, so they work in Expo Go
// and with no server. They follow the phone's notification settings (silent mode, Focus).
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { trainingDays } from './quests';

export type Time = { hour: number; minute: number };
export type Reminders = {
  workout: { on: boolean; time: Time };
  meals: { on: boolean; times: Time[] };
  sleep: { on: boolean; time: Time };
  weighIn: { on: boolean; time: Time };
};

export const DEFAULT_REMINDERS: Reminders = {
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

const MEAL_LINES = ['Breakfast. Start the protein count.', 'Lunch. Hit a protein source.', 'Snack. Shake, eggs or curd.', 'Dinner. Close out your fuel quest.'];

/** Replaces every scheduled ARISE reminder with the current settings. Returns how many were scheduled. */
export async function applyReminders(r: Reminders): Promise<number> {
  if (!supported) return 0;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const jobs: Notifications.NotificationRequestInput[] = [];

  if (r.workout.on) {
    for (const d of trainingDays()) {
      jobs.push({
        content: { title: `${d.name} today`, body: 'Your training quest is waiting. Clear it for STR XP.', sound: true },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: d.jsDay + 1, // expo: 1 = Sunday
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
    jobs.push({ content: { title: 'Wind down', body: 'Lights out soon. 8 hours of sleep earns VIT.', sound: true }, trigger: daily(r.sleep.time) });
  }
  if (r.weighIn.on) {
    jobs.push({
      content: { title: 'Weigh in', body: 'Before food. The System uses your trend to set calories.', sound: true },
      trigger: daily(r.weighIn.time),
    });
  }

  await Promise.all(jobs.map((j) => Notifications.scheduleNotificationAsync(j)));
  return jobs.length;
}
