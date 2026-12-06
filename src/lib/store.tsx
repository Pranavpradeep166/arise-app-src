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
import {
  ChestReward,
  FREEZE_EMPTY,
  FreezeState,
  LOGIN_EMPTY,
  LiftLog,
  LoginState,
  RankState,
  SetLog,
  applyFreezes,
  grantWeeklyFreeze,
  isRecord,
  setScore,
  openChest,
  stepRank,
  streakWithFreezes,
} from './progress';
import { Rank, rankFor } from './game';
import { earnedFeats, FeatFacts } from './feats';
import { emergencyFor } from './emergency';
import { longestStreak } from './achievements';
import { skillProgress } from './skills';
import { setExtraJobs } from './webpush';
import { DEFAULT_HABITS, HABIT_STAT, Habit, HabitGroup, HabitLog, HABITS_VERSION, cleanHabits, habitStreak, withPushups, habitXp, newHabit } from './habits';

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
  login: LoginState; // daily chest streak
  titles: string[]; // titles won from the chest
  title: string | null; // the one shown under your name
  freezes: FreezeState;
  rank: RankState; // the rank you've earned through trials (your level only opens the trial)
  lifts: LiftLog; // logged sets per exercise
  records: Record_[];
  habits: Habit[]; // your daily habit list, editable
  habitLog: HabitLog;
  habitsV: number; // which default-habit additions this save has had
};

export type Record_ = { date: string; id: string; title: string; set: SetLog };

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
  login: LOGIN_EMPTY,
  titles: [],
  title: null,
  freezes: FREEZE_EMPTY,
  rank: { earned: 'E', trialSince: null },
  lifts: {},
  records: [],
  habits: DEFAULT_HABITS,
  habitLog: {},
  habitsV: HABITS_VERSION,
};

type Store = Data & {
  ready: boolean;
  today: string;
  level: ReturnType<typeof levelFromXp>;
  streak: number;
  levelUp: number | null; // set when a level is gained, cleared by the UI
  dismissLevelUp: () => void;
  rankUp: Rank | null; // set when a trial is cleared, cleared by the UI
  dismissRankUp: () => void;
  titleUnlock: string | null; // set when a feat title is earned, cleared by the UI
  dismissTitleUnlock: () => void;
  /** Opens today's chest. Returns what was inside, or null if it was already opened. */
  openDailyChest: () => ChestReward | null;
  setTitle: (t: string | null) => void;
  toggleHabit: (id: string) => void;
  addHabit: (title: string, group: HabitGroup) => boolean;
  renameHabit: (id: string, title: string) => void;
  removeHabit: (id: string) => void;
  /** Saves today's sets for a training quest, ticks it, and returns true when it's a personal record. */
  logSets: (q: Quest, sets: SetLog[], allQuests: Quest[]) => boolean;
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
      login: { ...LOGIN_EMPTY, ...saved.login },
      titles: Array.isArray(saved.titles) ? saved.titles : [],
      freezes: { ...FREEZE_EMPTY, ...saved.freezes },
      // Saves from before trials keep the rank their level gave them: nobody is demoted.
      rank: saved.rank?.earned ? saved.rank : { earned: rankFor(levelFromXp(saved.xp ?? 0).level).rank, trialSince: null },
      lifts: saved.lifts && typeof saved.lifts === 'object' ? saved.lifts : {},
      records: Array.isArray(saved.records) ? saved.records : [],
      habits: withPushups(cleanHabits(saved.habits), saved.habits ? saved.habitsV : HABITS_VERSION),
      habitsV: HABITS_VERSION,
      habitLog: saved.habitLog && typeof saved.habitLog === 'object' && !Array.isArray(saved.habitLog) ? saved.habitLog : {},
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

/** What the feat titles are counted from. */
export function featFactsOf(d: Data, today: string): FeatFacts {
  const h = historyOf(d, today);
  const legDays = Object.entries(d.done).filter(([k, ids]) => ids.some((id) => id.startsWith('ex-')) && /legs|lower/i.test(h.slotOf(k) ?? '')).length;
  const days = (pre: string) => Object.values(d.done).filter((ids) => ids.some((id) => id.startsWith(pre))).length;
  const design = skillProgress(d.done).design;
  return {
    legDays,
    dsaDays: days('int-dsa'),
    designDone: design.done,
    designTotal: design.total,
    bestHabitStreak: Math.max(0, ...d.habits.map((x) => habitStreak(d.habitLog, x.id, today))),
    emergencies: days('em-'),
    records: d.records.length,
    bestStreak: longestStreak(d.cleared),
  };
}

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
  const [rankUp, setRankUp] = useState<Rank | null>(null);
  const [titleUnlock, setTitleUnlock] = useState<string | null>(null);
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

  // Each day: bank this week's streak freeze, and spend freezes on missed days so the streak survives.
  useEffect(() => {
    if (!ready || !data.profile) return;
    setData((d) => {
      if (!d.profile) return d;
      const granted = grantWeeklyFreeze(d.freezes, today);
      const freezes = applyFreezes(granted, new Set(d.cleared), today, d.profile.startDate);
      return freezes === d.freezes ? d : { ...d, freezes };
    });
  }, [ready, today, !!data.profile]);

  // Rank trials: open one when your level reaches a new rank, promote when it's cleared.
  useEffect(() => {
    if (!ready || !data.profile) return;
    const facts = { cleared: new Set(data.cleared), frozen: new Set(data.freezes.used), prDates: data.records.map((r) => r.date), today };
    const { state, promoted } = stepRank(data.rank, levelFromXp(data.xp).level, facts);
    if (state === data.rank) return;
    setData((d) => ({ ...d, rank: state }));
    if (promoted) setRankUp(promoted);
  }, [ready, today, data.xp, data.cleared, data.records, data.freezes.used, data.rank, !!data.profile]);

  // Feat titles: add any newly earned one to your titles and show the unlock.
  useEffect(() => {
    if (!ready || !data.profile) return;
    const fresh = earnedFeats(featFactsOf(data, today)).filter((t) => !data.titles.includes(t));
    if (!fresh.length) return;
    setData((d) => ({ ...d, titles: [...d.titles, ...fresh.filter((t) => !d.titles.includes(t))] }));
    setTitleUnlock(fresh[0]);
  }, [ready, today, data.done, data.records, data.habitLog, data.cleared, data.titles, !!data.profile]);

  // Emergency Quests for the next 7 days go to the push server, so the surprise arrives as a notification.
  useEffect(() => {
    if (!ready || !data.profile || !data.ai.device) return;
    const jobs = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(today, i);
      const e = emergencyFor(date, data.ai.device);
      if (!e) continue;
      const hh = String(Math.floor(e.opens / 60)).padStart(2, '0');
      const mm = String(e.opens % 60).padStart(2, '0');
      jobs.push({
        days: [parseDay(date).getDay()],
        time: `${hh}:${mm}`,
        date,
        title: 'Emergency Quest',
        body: `${e.quest.title}. Double XP: +${e.quest.xp}. Open for 90 minutes.`,
        tag: 'emergency',
        urgent: true,
      });
    }
    setExtraJobs(jobs);
    syncPush(data.reminders, scheduleOf(data.profile).weekdays).catch(() => {});
  }, [ready, today, data.ai.device, !!data.profile]);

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

  const openDailyChest = useCallback(() => {
    const got = openChest(data.login, today);
    if (!got) return null;
    const { reward } = got;
    setData((d) => {
      const again = openChest(d.login, today);
      if (!again) return d;
      const before = levelFromXp(d.xp).level;
      const xp = d.xp + again.reward.xp;
      if (levelFromXp(xp).level > before) setLevelUp(levelFromXp(xp).level);
      const t = again.reward.title;
      return { ...d, xp, login: again.state, titles: t && !d.titles.includes(t) ? [...d.titles, t] : d.titles };
    });
    return reward;
  }, [data.login, today]);

  const setTitle = useCallback((title: string | null) => setData((d) => ({ ...d, title })), []);

  const logSets = useCallback(
    (q: Quest, sets: SetLog[], allQuests: Quest[]) => {
      const clean = sets.filter((x) => x.reps > 0).map((x) => ({ kg: Math.max(0, x.kg), reps: Math.round(x.reps) }));
      if (!clean.length) return false;
      const earlier = (data.lifts[q.id] ?? []).filter((x) => x.date !== today);
      const record = isRecord(earlier, clean);
      setData((d) => {
        const past = (d.lifts[q.id] ?? []).filter((x) => x.date !== today);
        const best = clean.reduce((a, b) => (setScore(b) > setScore(a) ? b : a));
        const records = record ? [...d.records.filter((r) => !(r.date === today && r.id === q.id)), { date: today, id: q.id, title: q.title, set: best }].slice(-200) : d.records;
        return { ...d, records, lifts: { ...d.lifts, [q.id]: [...past, { date: today, sets: clean }].slice(-30) } };
      });
      if (!(data.done[today] ?? []).includes(q.id)) toggleQuest(q, allQuests);
      return record;
    },
    [data.lifts, data.done, today, toggleQuest],
  );

  const toggleHabit = useCallback(
    (id: string) => {
      setData((d) => {
        const habit = d.habits.find((h) => h.id === id);
        if (!habit) return d;
        const got = habitXp(d.habitLog[today] ?? [], d.habits, id);
        const xp = Math.max(0, d.xp + got.xp);
        const stat = HABIT_STAT[habit.group];
        if (levelFromXp(xp).level > levelFromXp(d.xp).level) setLevelUp(levelFromXp(xp).level);
        return {
          ...d,
          xp,
          statXp: { ...d.statXp, [stat]: Math.max(0, d.statXp[stat] + got.xp) },
          habitLog: { ...d.habitLog, [today]: got.ticked },
        };
      });
    },
    [today],
  );

  const addHabit = useCallback((title: string, group: HabitGroup) => {
    if (!title.trim()) return false;
    setData((d) => {
      const h = newHabit(title, group, d.habits);
      return h ? { ...d, habits: [...d.habits, h] } : d;
    });
    return true;
  }, []);

  const renameHabit = useCallback((id: string, title: string) => {
    const t = title.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (t) setData((d) => ({ ...d, habits: d.habits.map((h) => (h.id === id ? { ...h, title: t } : h)) }));
  }, []);

  // Past ticks stay in the log (XP already earned is kept); the habit just leaves the list.
  const removeHabit = useCallback((id: string) => setData((d) => ({ ...d, habits: d.habits.filter((h) => h.id !== id) })), []);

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
      streak: streakWithFreezes(clearedSet, new Set(data.freezes.used), today),
      levelUp,
      dismissLevelUp: () => setLevelUp(null),
      rankUp,
      dismissRankUp: () => setRankUp(null),
      titleUnlock,
      dismissTitleUnlock: () => setTitleUnlock(null),
      openDailyChest,
      setTitle,
      logSets,
      toggleHabit,
      addHabit,
      renameHabit,
      removeHabit,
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
  }, [data, ready, today, levelUp, rankUp, titleUnlock, openDailyChest, setTitle, logSets, toggleHabit, addHabit, renameHabit, removeHabit, saveProfile, toggleQuest, logWeight, rateSession, setReminders, snoozeCheckin, toggleMute, saveVerdict, setAi, saveBriefing, reset, exportData, importData, recoveredFromBackup]);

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
