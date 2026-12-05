// App state, persisted on-device with AsyncStorage.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { PROFILE_DEFAULTS, Profile, STATS, Stat, addDays, dayKey, levelFromXp, nutritionTargets, parseDay, streak } from './game';
import { ADAPTIVE_EMPTY, AdaptiveData, Feel, afterRating, calorieCheck, prescriptionFor } from './adaptive';
import { DayPlan, Quest, required, planForDay, projectedSlot, scheduleOf, slotOf, trainingCount } from './quests';
import { mindQuests } from './skills';
import { weekStart } from './checkin';
import { sfx } from './sfx';
import { DEFAULT_REMINDERS, Reminders, applyReminders } from './reminders';
import { syncPush } from './webpush';
import { AiSettings, Briefing, DEFAULT_AI, newDeviceId } from './system';

const STORAGE_KEY = 'arise:v1';
/** Copy of the save as it was when the app last opened cleanly: a fallback if the main save is ever damaged. */
const BACKUP_KEY = 'arise:v1:backup';
const CORRUPT_KEY = 'arise:v1:corrupt';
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
  // Day the Push/Pull/Legs queue started. Saves from the old Upper/Lower split get today on first load,
  // so old sessions don't shift the new queue or its per-workout tips.
  programSince: string | null;
  ai: AiSettings; // Claude writes the System's messages
  briefing: Briefing | null; // today's briefing, written once a day
};

export type SavedVerdict = { date: string; tone: string; headline: string; lines: string[] };

const EMPTY: Data = {
  profile: null,
  xp: 0,
  statXp: { STR: 0, AGI: 0, VIT: 0, DIS: 0, INT: 0 },
  done: {},
  cleared: [],
  weights: [],
  adaptive: ADAPTIVE_EMPTY,
  reminders: DEFAULT_REMINDERS,
  muted: false,
  checkinSnoozedOn: null,
  lastVerdict: null,
  programSince: null,
  ai: DEFAULT_AI,
  briefing: null,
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
  setAi: (ai: AiSettings) => void;
  saveBriefing: (b: Briefing) => void;
  reset: () => void;
  missedYesterday: boolean;
  /** The whole save as a JSON backup string. */
  exportData: () => string;
  /** Replaces all data with a backup. Returns an error message, or null when it worked. */
  importData: (text: string) => string | null;
  /** Set when the main save couldn't be read and the app fell back to the last good copy. */
  recoveredFromBackup: boolean;
};

const Ctx = createContext<Store | null>(null);

/**
 * Turns a parsed save (or backup) into current-format Data, or null if it isn't an ARISE save.
 * Older saves predate some fields, so new defaults fill the gaps.
 */
export function hydrate(raw: unknown, today: string): { data: Data; migrated: boolean } | null {
  if (!raw || typeof raw !== 'object') return null;
  // Accept an exported backup ({ app: 'arise', data }) as well as the raw save.
  const r = raw as Record<string, unknown>;
  const saved = (r.app === 'arise' && r.data && typeof r.data === 'object' ? r.data : r) as Partial<Data>;
  if (saved.profile !== null && saved.profile !== undefined && typeof saved.profile !== 'object') return null;
  if (saved.done !== undefined && (typeof saved.done !== 'object' || Array.isArray(saved.done))) return null;
  if (!saved.profile && !saved.done) return null;
  const migrated = !!saved.profile && !saved.programSince;
  return {
    migrated,
    data: {
      ...EMPTY,
      ...saved,
      // Profiles from before goals existed keep the plan they had: 6-day lean bulk, V-taper + glutes.
      profile: saved.profile ? { ...PROFILE_DEFAULTS, ...saved.profile } : null,
      done: saved.done ?? {},
      cleared: Array.isArray(saved.cleared) ? saved.cleared : [],
      weights: Array.isArray(saved.weights) ? saved.weights : [],
      adaptive: { ...ADAPTIVE_EMPTY, ...saved.adaptive },
      statXp: { ...EMPTY.statXp, ...saved.statXp },
      reminders: { ...DEFAULT_REMINDERS, ...saved.reminders },
      programSince: migrated ? today : (saved.programSince ?? null),
      ai: { ...DEFAULT_AI, ...saved.ai, device: saved.ai?.device || newDeviceId() },
    },
  };
}

const parse = (raw: string | null) => {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined; // damaged
  }
};

/** First day that counts for the training queue and the adaptive rules. */
export function sinceOf(d: Pick<Data, 'profile' | 'programSince'>, today: string) {
  const start = d.profile?.startDate ?? today;
  return d.programSince && d.programSince > start ? d.programSince : start;
}

/** Everything the adaptive rules need to read from saved data. */
export function historyOf(d: Data, today: string) {
  const equipment = d.profile?.equipment ?? 'gym';
  const focus = d.profile?.focus ?? PROFILE_DEFAULTS.focus;
  const sched = scheduleOf(d.profile);
  const startDate = sinceOf(d, today);
  return {
    today,
    startDate,
    done: d.done,
    adaptive: d.adaptive,
    slotOf: (k: string) => slotOf(k, d.done, startDate, sched),
    trainingCount: (slot: Parameters<typeof trainingCount>[1]) => trainingCount(equipment, slot, focus),
  };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(EMPTY);
  const [ready, setReady] = useState(false);
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const [recoveredFromBackup, setRecovered] = useState(false);
  const loaded = useRef(false);

  // "Today" follows the clock: refresh it when the app comes back to the foreground and once a minute,
  // so a phone left open overnight doesn't log the morning's quests to yesterday.
  const [today, setToday] = useState(dayKey);
  useEffect(() => {
    const sync = () => setToday((t) => (t === dayKey() ? t : dayKey()));
    const sub = AppState.addEventListener('change', (st) => st === 'active' && sync());
    const id = setInterval(sync, 60_000);
    return () => {
      sub.remove();
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    (async () => {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      let got = hydrate(parse(raw), dayKey());
      if (got && raw) {
        await AsyncStorage.setItem(BACKUP_KEY, raw); // last known good copy
      } else if (raw) {
        // The main save is damaged: keep it aside rather than overwrite it, and fall back to the backup.
        await AsyncStorage.setItem(CORRUPT_KEY, raw);
        got = hydrate(parse(await AsyncStorage.getItem(BACKUP_KEY)), dayKey());
        if (got) setRecovered(true);
      }
      if (!got) return;
      // Workout reminders move from 4 fixed weekdays to Monday–Saturday.
      if (got.migrated && got.data.reminders.workout.on) applyReminders(got.data.reminders, scheduleOf(got.data.profile).weekdays).catch(() => {});
      setData(got.data);
    })()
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
    setData((d) => {
      const old = d.profile;
      // A new number of days is a new split, so its queue starts over today.
      const newSplit = !!old && old.days !== p.days;
      // Calorie nudges were tuned to the old goal's pace; start the new goal from its own formula.
      const newGoal = !!old && old.goal !== p.goal;
      if (newSplit) {
        const weekdays = scheduleOf(p).weekdays;
        applyReminders(d.reminders, weekdays).catch(() => {});
        syncPush(d.reminders, weekdays).catch(() => {});
      }
      return {
        ...d,
        profile: { ...p, startDate: old?.startDate ?? dayKey() },
        programSince: newSplit ? dayKey() : (d.programSince ?? dayKey()),
        adaptive: newGoal ? { ...d.adaptive, kcalAdjust: 0, kcalAdjustedOn: null } : newSplit ? { ...d.adaptive, deloadUntil: null } : d.adaptive,
        weights: d.weights.length ? d.weights : [{ date: dayKey(), kg: p.weightKg }],
        ai: d.ai.device ? d.ai : { ...d.ai, device: newDeviceId() },
        briefing: newSplit || newGoal ? null : d.briefing, // today's briefing was written for the old plan
      };
    });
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
        const nowCleared = required(allQuests).every((x) => doneToday.has(x.id));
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
      const kcal = d.profile ? calorieCheck(weights, d.adaptive, date, nutritionTargets({ ...d.profile, weightKg: kg }).pacePct) : null;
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
  const setAi = useCallback((ai: AiSettings) => setData((d) => ({ ...d, ai })), []);
  const saveBriefing = useCallback((briefing: Briefing) => setData((d) => ({ ...d, briefing })), []);

  const setReminders = useCallback((reminders: Reminders) => setData((d) => ({ ...d, reminders })), []);

  const exportData = useCallback(
    () => JSON.stringify({ app: 'arise', version: 1, exportedAt: new Date().toISOString(), data }),
    [data],
  );

  const importData = useCallback((text: string) => {
    const got = hydrate(parse(text.trim()), dayKey());
    if (!got) return 'That isn’t an ARISE backup. Copy the whole backup text and try again.';
    setData(got.data);
    applyReminders(got.data.reminders, scheduleOf(got.data.profile).weekdays).catch(() => {});
    return null;
  }, []);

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
      setAi,
      saveBriefing,
      reset,
      missedYesterday,
      exportData,
      importData,
      recoveredFromBackup,
    };
  }, [data, ready, today, levelUp, saveProfile, toggleQuest, logWeight, rateSession, setReminders, snoozeCheckin, toggleMute, saveVerdict, setAi, saveBriefing, reset, exportData, importData, recoveredFromBackup]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore must be used inside StoreProvider');
  return s;
}

export function useTodayPlan() {
  const s = useStore();
  const { profile, today, missedYesterday, done, adaptive, programSince } = s;
  return useMemo(() => {
    if (!profile) return null;
    const d = { ...EMPTY, profile, done, adaptive, programSince };
    const slot = slotOf(today, done, sinceOf(d, today), scheduleOf(profile));
    // Judge today's prescription only from earlier days, so ticking quests today doesn't change it.
    const prescription = slot ? prescriptionFor(historyOf(d, today), slot) : undefined;
    const mind = mindQuests(done, today, parseDay(today).getDay() === 0); // Sunday: milestone build
    return planForDay(profile, today, missedYesterday, { slot, prescription, kcalAdjust: adaptive.kcalAdjust, mind });
  }, [profile, today, missedYesterday, done, adaptive, programSince]);
}

export type WeekDay = {
  key: string;
  plan: DayPlan;
  status: 'done' | 'missed' | 'today' | 'upcoming' | 'off';
};

/**
 * Seven days with each day's workout, plus the next training session after today.
 * Normally this week, Monday to Sunday; in the first week of the plan it starts on the plan's first day instead.
 */
export function useWeekPlan() {
  const { profile, today, done, adaptive, programSince } = useStore();
  const todayPlan = useTodayPlan();
  return useMemo(() => {
    if (!profile || !todayPlan) return null;
    const d = { ...EMPTY, profile, done, adaptive, programSince };
    const since = sinceOf(d, today);
    const trained = (k: string) => (done[k] ?? []).some((id) => id.startsWith('ex-'));

    const planFor = (k: string): DayPlan => {
      if (k === today) return todayPlan;
      // Past days show the workout they held; future days assume you train every day until then.
      const slot = projectedSlot(k, today, done, since, scheduleOf(profile));
      let prescription = slot && k > today ? prescriptionFor(historyOf(d, k), slot) : undefined;
      // Days between now and then haven't happened yet, so don't forecast a comeback for them.
      if (prescription?.mode === 'comeback') prescription = undefined;
      return planForDay(profile, k, false, { slot, prescription, kcalAdjust: adaptive.kcalAdjust });
    };

    const monday = weekStart(today);
    const first = since > monday ? since : monday;
    const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
      const k = addDays(first, i);
      const plan = planFor(k);
      const status: WeekDay['status'] =
        k === today ? 'today' : !plan.isTraining ? 'off' : k > today ? 'upcoming' : trained(k) ? 'done' : 'missed';
      return { key: k, plan, status };
    });

    let next: { key: string; plan: DayPlan } | null = null;
    for (let i = 1; i <= 7 && !next; i++) {
      const k = addDays(today, i);
      const plan = planFor(k);
      if (plan.isTraining) next = { key: k, plan };
    }
    return { days, next };
  }, [profile, today, done, adaptive, programSince, todayPlan]);
}

export { STATS };
