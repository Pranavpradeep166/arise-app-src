// App state, persisted on-device with AsyncStorage.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Profile, STATS, Stat, addDays, dayKey, levelFromXp, streak } from './game';
import { Quest, planForDay } from './quests';

const STORAGE_KEY = 'arise:v1';
export const DAY_CLEAR_BONUS = 50;

type Data = {
  profile: Profile | null;
  xp: number;
  statXp: Record<Stat, number>;
  done: Record<string, string[]>; // dayKey -> completed quest ids
  cleared: string[]; // dayKeys where every quest was completed
  weights: { date: string; kg: number }[];
};

const EMPTY: Data = {
  profile: null,
  xp: 0,
  statXp: { STR: 0, AGI: 0, VIT: 0, DIS: 0 },
  done: {},
  cleared: [],
  weights: [],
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
  reset: () => void;
  missedYesterday: boolean;
};

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(EMPTY);
  const [ready, setReady] = useState(false);
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const loaded = useRef(false);
  const today = dayKey();

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => raw && setData({ ...EMPTY, ...JSON.parse(raw) }))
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
      return { ...d, weights, profile: d.profile ? { ...d.profile, weightKg: kg } : d.profile };
    });
  }, []);

  const reset = useCallback(() => setData(EMPTY), []);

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
      reset,
      missedYesterday,
    };
  }, [data, ready, today, levelUp, saveProfile, toggleQuest, logWeight, reset]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}

export function useTodayPlan() {
  const s = useStore();
  return useMemo(
    () => (s.profile ? planForDay(s.profile, s.today, s.missedYesterday) : null),
    [s.profile, s.today, s.missedYesterday],
  );
}

export { STATS };
