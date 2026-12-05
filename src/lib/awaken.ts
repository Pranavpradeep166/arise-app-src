// When to show the wake-up scene: when ARISE is opened with ?awaken=1 (the wake-up notification, the
// alarm shortcut automation), from the Preview button, or the first time it's opened in the 90 minutes
// after the wake-up time.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { Time } from './reminders';

const SHOWN_KEY = 'arise:awakened';
export const AWAKEN_WINDOW_MIN = 90;

const listeners = new Set<() => void>();
/** Opens the scene now (Preview). */
export const openAwaken = () => listeners.forEach((l) => l());
export const onOpenAwaken = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

/** True (once) when the page was opened from a wake-up link. Removes the flag from the address. */
export function takeAwakenLink(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const url = new URL(window.location.href);
  if (url.searchParams.get('awaken') !== '1') return false;
  url.searchParams.delete('awaken');
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  return true;
}

/** Minutes since today's wake-up time, or a negative number before it. */
export function minutesSinceWake(wake: Time, now: Date) {
  return now.getHours() * 60 + now.getMinutes() - (wake.hour * 60 + wake.minute);
}

export const inWakeWindow = (wake: Time, now: Date) => {
  const m = minutesSinceWake(wake, now);
  return m >= 0 && m <= AWAKEN_WINDOW_MIN;
};

export const shownToday = async (today: string) => (await AsyncStorage.getItem(SHOWN_KEY).catch(() => null)) === today;
export const markShown = (today: string) => AsyncStorage.setItem(SHOWN_KEY, today).catch(() => {});
