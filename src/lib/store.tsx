// App state, persisted on-device with AsyncStorage.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Profile, STATS, Stat, addDays, dayKey, levelFromXp, parseDay, streak } from './game';
import { ADAPTIVE_EMPTY, AdaptiveData, Feel, afterRating, calorieCheck, prescriptionFor } from './adaptive';
import { DayPlan, Quest, catchUpFor, planForDay, slotOf, trainingCount } from './quests';
import { weekStart } from './checkin';
import { sfx } from './sfx';
import { DEFAULT_REMINDERS, Reminders, applyReminders } from './reminders';

const STORAGE_KEY = 'arise:v1';
export const DAY_CLEAR_BONUS = 50;

type Data = {
  profile: Profile | null;
  xp: number;
  statXp: Record<Stat, number>;
  done: Record<string, string[]>; // dayKey -> completed quest ids
  cleared: string[]; // dayKeys where every quest was completed
  weights: { date: string; kg: number }[];
  adaptive: AdaptiveData;
  reminders: Reminders;
  muted: boolean; // UI sounds off
  checkinSnoozedOn: string | null; // "Ask me later" hides the weekly weigh-in for the rest of that day
  lastVerdict: SavedVerdict | null;
};

export type SavedVerdict = { date: string; tone: string; headline: string; lines: string[] };

const EMPTY: Data = {
  profile: null,
  xp: 0,
  statXp: { STR: 0, AGI: 0, VIT: 0, DIS: 0 },
  done: {},
  cleared: [],
  weights: [],
  adaptive: ADAPTIVE_EMPTY,
  reminders: DEFAULT_REMINDERS,
  muted: false,
  checkinSnoozedOn: null,
  lastVerdict: null,
};

type Store = Data & {
  ready: boolean;
  today: string;
  level: ReturnType<typeof levelFromXp>;
  streak: number;
  levelUp: number | null; // set when a level is gained, cleared by the UI
  dismissLevelUp: () => void;
  saveProfile: (p: Omit<Profile, 'startDate'>) => void;
  toggleQuest: (q: Quest, allQuests: Quest[]) => void;
  logWeight: (kg: number) => void;
  rateSession: (feel: Feel) => void;
  setReminders: (r: Reminders) => void;
  snoozeCheckin: () => void;
  toggleMute: () => void;
  saveVerdict: (v: SavedVerdict) => void;
  reset: () => void;
  missedYesterday: boolean;
};

const Ctx = createContext<Store | null>(null);

/** Everything the adaptive rules need to read from saved data. */
export function historyOf(d: Data, today: string) {
  const equipment = d.profile?.equipment ?? 'gym';
  const startDate = d.profile?.startDate ?? today;
  return {
    today,
    startDate,
    done: d.done,
    adaptive: d.adaptive,
    slotOf: (k: string) => slotOf(k, d.done, startDate), // includes Saturday catch-ups
    trainingCount: (slot: Parameters<typeof trainingCount>[1]) => trainingCount(equipment, slot),
  };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(EMPTY);
  const [ready, setReady] = useState(false);
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const loaded = useRef(false);
  const today = dayKey();

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw);
        // Older saves predate these fields; merge so new defaults fill the gaps.
        setData({
          ...EMPTY,
          ...saved,
          adaptive: { ...ADAPTIVE_EMPTY, ...saved.adaptive },
          reminders: { ...DEFAULT_REMINDERS, ...saved.reminders },
        });
      })
      .catch(() => {})
      .finally(() => {
        loaded.current = true;
        setReady(true);
      });
  }, []);

  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {});
  }, [data]);

  const saveProfile = useCallback((p: Omit<Profile, 'startDate'>) => {
    setData((d) => ({
      ...d,
      profile: { ...p, startDate: d.profile?.startDate ?? dayKey() },
      weights: d.weights.length ? d.weights : [{ date: dayKey(), kg: p.weightKg }],
    }));
  }, []);

  const toggleQuest = useCallback(
    (q: Quest, allQuests: Quest[]) => {
      setData((d) => {
        const doneToday = new Set(d.done[today] ?? []);
        const completing = !doneToday.has(q.id);
        if (completing) doneToday.add(q.id);
        else doneToday.delete(q.id);

        const sign = completing ? 1 : -1;
        let xp = d.xp + sign * q.xp;
        const statXp = { ...d.statXp, [q.stat]: Math.max(0, d.statXp[q.stat] + sign * q.xp) };

        const wasCleared = d.cleared.includes(today);
        const nowCleared = allQuests.every((x) => doneToday.has(x.id));
        let cleared = d.cleared;
        if (nowCleared && !wasCleared) {
          xp += DAY_CLEAR_BONUS;
          cleared = [...d.cleared, today];
        } else if (!nowCleared && wasCleared) {
          xp -= DAY_CLEAR_BONUS;
          cleared = d.cleared.filter((k) => k !== today);
        }

        const before = levelFromXp(d.xp).level;
        const after = levelFromXp(xp).level;
        if (after > before) setLevelUp(after);

        return { ...d, xp: Math.max(0, xp), statXp, cleared, done: { ...d.done, [today]: [...doneToday] } };
      });
    },
    [today],
  );

  const logWeight = useCallback((kg: number) => {
    setData((d) => {
      const date = dayKey();
      const weights = [...d.weights.filter((w) => w.date !== date), { date, kg }].sort((a, b) => a.date.localeCompare(b.date));
      const kcal = calorieCheck(weights, d.adaptive, date);
      return {
        ...d,
        weights,
        profile: d.profile ? { ...d.profile, weightKg: kg } : d.profile,
        adaptive: kcal ? { ...d.adaptive, ...kcal } : d.adaptive,
      };
    });
  }, []);

  const rateSession = useCallback(
    (feel: Feel) => {
      setData((d) => {
        const h = historyOf(d, today);
        const { deloadUntil } = afterRating(h, today, feel);
        return { ...d, adaptive: { ...d.adaptive, feel: { ...d.adaptive.feel, [today]: feel }, deloadUntil } };
      });
    },
    [today],
  );

  const toggleMute = useCallback(() => setData((d) => ({ ...d, muted: !d.muted })), []);
  useEffect(() => sfx.setMuted(data.muted), [data.muted]);

  const snoozeCheckin = useCallback(() => setData((d) => ({ ...d, checkinSnoozedOn: today })), [today]);
  const saveVerdict = useCallback((lastVerdict: SavedVerdict) => setData((d) => ({ ...d, lastVerdict })), []);

  const setReminders = useCallback((reminders: Reminders) => setData((d) => ({ ...d, reminders })), []);

  const reset = useCallback(() => {
    applyReminders(DEFAULT_REMINDERS).catch(() => {}); // all off: clears scheduled reminders
    setData(EMPTY);
  }, []);

  const value = useMemo<Store>(() => {
    const clearedSet = new Set(data.cleared);
    const yesterday = addDays(today, -1);
    const missedYesterday = !!data.profile && data.profile.startDate <= yesterday && !clearedSet.has(yesterday);
    return {
      ...data,
      ready,
      today,
      level: levelFromXp(data.xp),
      streak: streak(clearedSet, today),
      levelUp,
      dismissLevelUp: () => setLevelUp(null),
      saveProfile,
      toggleQuest,
      logWeight,
      rateSession,
      setReminders,
      snoozeCheckin,
      toggleMute,
      saveVerdict,
      reset,
      missedYesterday,
    };
  }, [data, ready, today, levelUp, saveProfile, toggleQuest, logWeight, rateSession, setReminders, snoozeCheckin, toggleMute, saveVerdict, reset]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}

export function useTodayPlan() {
  const s = useStore();
  const { profile, today, missedYesterday, done, adaptive } = s;
  return useMemo(() => {
    if (!profile) return null;
    const slot = slotOf(today, done, profile.startDate);
    // Judge today's prescription only from earlier days, so ticking quests today doesn't change it.
    const h = historyOf({ ...EMPTY, profile, done, adaptive }, today);
    const prescription = slot ? prescriptionFor(h, slot) : undefined;
    return planForDay(profile, today, missedYesterday, { prescription, kcalAdjust: adaptive.kcalAdjust, done });
  }, [profile, today, missedYesterday, done, adaptive]);
}

export type WeekDay = {
  key: string;
  plan: DayPlan;
  status: 'done' | 'missed' | 'today' | 'upcoming' | 'off';
  /** A future Saturday that will turn into a catch-up session if one is missed. */
  flex: boolean;
};

/** This week, Monday to Sunday, with each day's workout, plus the next training session after today. */
export function useWeekPlan() {
  const { profile, today, done, adaptive } = useStore();
  const todayPlan = useTodayPlan();
  return useMemo(() => {
    if (!profile || !todayPlan) return null;
    const d = { ...EMPTY, profile, done, adaptive };
    const trained = (k: string) => (done[k] ?? []).some((id) => id.startsWith('ex-'));

    // A future day knows only what has already happened: Saturday catches up a session missed before today.
    const planFor = (k: string): DayPlan => {
      if (k === today) return todayPlan;
      if (k < today) return planForDay(profile, k, false, { kcalAdjust: adaptive.kcalAdjust, done });
      const cu = catchUpFor(k, done, profile.startDate);
      const known = cu && cu.from < today ? done : undefined;
      const slot = slotOf(k, known, profile.startDate);
      let prescription = slot ? prescriptionFor(historyOf(d, k), slot) : undefined;
      // Days between now and then haven't happened yet, so don't forecast a comeback for them.
      if (prescription?.mode === 'comeback') prescription = undefined;
      return planForDay(profile, k, false, { prescription, kcalAdjust: adaptive.kcalAdjust, done: known });
    };

    const monday = weekStart(today);
    const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
      const k = addDays(monday, i);
      const plan = planFor(k);
      const status: WeekDay['status'] =
        k === today ? 'today' : !plan.isTraining ? 'off' : k > today ? 'upcoming' : trained(k) ? 'done' : k < profile.startDate ? 'off' : 'missed';
      return { key: k, plan, status, flex: k > today && !plan.isTraining && parseDay(k).getDay() === 6 };
    });

    let next: { key: string; plan: DayPlan } | null = null;
    for (let i = 1; i <= 7 && !next; i++) {
      const k = addDays(today, i);
      const plan = planFor(k);
      if (plan.isTraining) next = { key: k, plan };
    }
    return { days, next };
  }, [profile, today, done, adaptive, todayPlan]);
}

export { STATS };
