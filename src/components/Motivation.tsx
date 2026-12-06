// Motivation UI: the daily chest, the streak flame, rank trials, the rank-up moment, set logging and records.
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { Mode } from '../lib/adaptive';
import { addDays, levelFromXp, parseDay, rankInfo } from '../lib/game';
import { ChestReward, SetLog, TRIALS, activeTrial, chestReward, setScore, suggestSets, trialProgress } from '../lib/progress';
import { Quest } from '../lib/quests';
import { sfx } from '../lib/sfx';
import { Record_, useStore } from '../lib/store';
import { colors, fonts, space, type } from '../lib/theme';
import { Emblem } from './art';
import { ChestAnimation } from './ChestAnimation';
import { LottieMoment } from './LottieMoment';
import { Bar, Button, Flourish, Panel } from './ui';

const success = () => Platform.OS !== 'web' && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

// ---------- Daily chest ----------

function ChestIcon({ open, color }: { open: boolean; color: string }) {
  return (
    <Svg width={64} height={56} viewBox="0 0 64 56">
      {open ? (
        <Path d="M8,20 L14,4 H50 L56,20" stroke={color} strokeWidth={2} fill={`${color}22`} strokeLinejoin="round" />
      ) : (
        <Path d="M8,24 Q8,10 32,10 Q56,10 56,24 Z" stroke={color} strokeWidth={2} fill={`${color}22`} strokeLinejoin="round" />
      )}
      <Rect x={8} y={24} width={48} height={28} stroke={color} strokeWidth={2} fill={`${color}14`} />
      <Rect x={28} y={20} width={8} height={12} stroke={color} strokeWidth={2} fill={colors.bg} />
      <Path d="M8,36 H56" stroke={color} strokeWidth={1} strokeOpacity={0.5} />
    </Svg>
  );
}

/** Shown on the Quests screen until today's chest is opened, then shows what was inside. */
export function DailyChest() {
  const s = useStore();
  const reduced = useReducedMotion();
  const [got, setGot] = useState<ChestReward | null>(null);
  const ready = s.login.last !== s.today;
  if (!ready && !got) return null;
  const nextDay = s.login.last === addDays(s.today, -1) ? s.login.streak + 1 : 1;
  const preview = chestReward(nextDay);
  const accent = (got ?? preview).big ? colors.gold : colors.primary;

  const open = () => {
    const r = s.openDailyChest();
    if (!r) return;
    sfx.play(r.big ? 'levelup' : 'complete');
    success();
    setGot(r);
  };

  return (
    <Panel title="Daily Chest" accent={accent} style={{ marginTop: space.xl }}>
      <View style={styles.chestRow}>
        {reduced ? (
          // Reduce Motion: the still, code-drawn chest instead of the animation.
          <ChestIcon open={!!got} color={accent} />
        ) : (
          <ChestAnimation open={!!got} size={120} />
        )}
        <View style={{ flex: 1 }}>
          {got ? (
            <>
              <Text style={[styles.chestBig, { color: accent }]}>+{got.xp} XP</Text>
              {got.title ? <Text style={styles.chestTitle}>Title earned: {got.title}</Text> : null}
              <Text style={styles.sub}>Login streak: day {got.day}. Come back tomorrow for day {got.day + 1}.</Text>
            </>
          ) : (
            <>
              <Text style={styles.chestHead}>Day {nextDay} of your login streak</Text>
              <Text style={styles.sub}>{preview.big ? 'A big chest today, with a title.' : `Bigger chests on day ${nextDay < 7 ? 7 : Math.ceil(nextDay / 7) * 7} and day 30.`}</Text>
            </>
          )}
        </View>
      </View>
      {!got ? <Button title="Open chest" onPress={open} tone={accent} /> : null}
    </Panel>
  );
}

// ---------- Streak flame ----------

/** The streak as a flame that grows with it, plus banked freezes. */
export function StreakFlame() {
  const s = useStore();
  const n = s.streak;
  const hot = n >= 7 ? colors.gold : n > 0 ? colors.danger : colors.muted;
  const scale = n === 0 ? 0.8 : Math.min(1.25, 0.9 + n / 40);
  const frozenYesterday = s.freezes.used.includes(addDays(s.today, -1));
  return (
    <View style={styles.flameRow} accessibilityLabel={`${n}-day streak, ${s.freezes.count} streak freeze${s.freezes.count === 1 ? '' : 's'}`}>
      <Svg width={28 * scale} height={34 * scale} viewBox="0 0 28 34">
        <Path d="M14,1 C18,9 26,13 26,22 C26,29 20,33 14,33 C8,33 2,29 2,22 C2,16 6,13 8,8 C10,13 12,14 13,14 C12,9 12,5 14,1 Z" fill={`${hot}33`} stroke={hot} strokeWidth={1.6} />
        <Path d="M14,16 C16,20 19,22 19,26 C19,29 17,31 14,31 C11,31 9,29 9,26 C9,23 12,21 14,16 Z" fill={hot} opacity={n ? 0.9 : 0.3} />
      </Svg>
      <View style={{ flex: 1 }}>
        <Text style={[styles.flameNum, { color: n ? colors.text : colors.muted }]}>{n ? `${n}-day streak` : 'No streak yet'}</Text>
        <Text style={styles.sub}>
          {frozenYesterday ? 'A freeze saved your streak yesterday. ' : ''}
          {s.freezes.count} freeze{s.freezes.count === 1 ? '' : 's'} banked · 1 more each week
        </Text>
      </View>
    </View>
  );
}

// ---------- Rank trials ----------

/** The trial standing between you and the next rank. */
export function TrialCard() {
  const s = useStore();
  const level = levelFromXp(s.xp).level;
  const trial = activeTrial(s.rank, level);
  if (!trial || !s.rank.trialSince) return null;
  const facts = { cleared: new Set(s.cleared), frozen: new Set(s.freezes.used), prDates: s.records.map((r) => r.date), today: s.today };
  const p = Math.min(trial.goal, trialProgress(trial, s.rank.trialSince, facts));
  return (
    <Panel title="Rank Trial" accent={colors.gold} style={{ marginTop: space.xl }}>
      <Text style={styles.trialName}>{trial.name}</Text>
      <Text style={styles.trialTask}>{trial.task} to rise to Rank {trial.to}.</Text>
      <View style={{ marginTop: space.md }}>
        <Bar value={p / trial.goal} color={colors.gold} height={6} />
      </View>
      <Text style={styles.sub}>
        {p} / {trial.goal}
        {trial.kind === 'streak' ? ' days in a row' : trial.kind === 'prs' ? ' records' : ' days'} · counted from{' '}
        {parseDay(s.rank.trialSince).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
      </Text>
    </Panel>
  );
}

/** Text for the Status screen: what the next rank needs. */
export function nextRankLine(s: ReturnType<typeof useStore>) {
  const trial = activeTrial(s.rank, levelFromXp(s.xp).level);
  if (trial) return `Trial open: ${trial.task.toLowerCase()} to reach Rank ${trial.to}.`;
  return null;
}

/** The promotion moment: rare, so it gets the full burst. */
export function RankUp() {
  const s = useStore();
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!s.rankUp) return;
    sfx.play('levelup');
    success();
  }, [s.rankUp]);
  if (!s.rankUp) return null;
  const info = rankInfo(s.rankUp);
  const trial = TRIALS[s.rankUp as keyof typeof TRIALS];
  return (
    <Modal transparent animationType="fade" visible onRequestClose={s.dismissRankUp}>
      <Pressable style={styles.backdrop} onPress={s.dismissRankUp} accessibilityRole="button" accessibilityLabel={`Rank up. You are now Rank ${info.rank}, ${info.title}. Tap to continue.`}>
        <Animated.View
          style={{
            width: '100%',
            maxWidth: 360,
            animationName: reduced ? { from: { opacity: 0 }, to: { opacity: 1 } } : { from: { opacity: 0, transform: [{ scale: 0.9 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } },
            animationDuration: '500ms',
            animationTimingFunction: 'ease-out',
          }}
        >
          <Panel title="Trial Cleared" accent={colors.gold}>
            <Text style={styles.rankKicker}>{trial?.name ?? 'Trial'} complete</Text>
            <View style={{ alignItems: 'center', justifyContent: 'center', marginVertical: space.lg }}>
              {reduced ? null : <LottieMoment name="badge" fit="contain" style={styles.badgeFx} />}
              <Animated.View
                style={
                  reduced
                    ? undefined
                    : { animationName: { from: { opacity: 0, transform: [{ scale: 0.6 }, { rotate: '-20deg' }] }, to: { opacity: 1, transform: [{ scale: 1 }, { rotate: '0deg' }] } }, animationDuration: '900ms', animationTimingFunction: 'ease-out' }
                }
              >
                <Emblem size={150} rank={info.rank} color={colors.gold} />
              </Animated.View>
            </View>
            <Text style={styles.rankTitle}>Rank {info.rank}</Text>
            <Text style={styles.rankSub}>{info.title}</Text>
            <Flourish color={colors.gold} width={200} />
            <Text style={styles.tap}>Tap to continue</Text>
          </Panel>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

// ---------- Sets, reps and records ----------

const fmt = (x: SetLog) => (x.kg ? `${+x.kg.toFixed(2)} kg × ${x.reps}` : `${x.reps} reps`);

/** Weight and reps per set for one exercise, pre-filled from last time and the System's plan for today. */
export function SetLogger({ quest, mode, allQuests, onRecord }: { quest: Quest; mode: Mode; allQuests: Quest[]; onRecord: (r: Record_) => void }) {
  const s = useStore();
  const history = s.lifts[quest.id] ?? [];
  const todayLog = history.find((h) => h.date === s.today);
  const last = [...history].reverse().find((h) => h.date !== s.today);
  const plan = useMemo(() => suggestSets(last?.sets, quest.detail, mode), [last, quest.detail, mode]);
  const [rows, setRows] = useState<{ kg: string; reps: string }[]>(() =>
    (todayLog?.sets ?? plan.sets).map((x) => ({ kg: x.kg ? String(x.kg) : '', reps: x.reps ? String(x.reps) : '' })),
  );
  const [saved, setSaved] = useState(!!todayLog);
  const num = (v: string) => Number(v.replace(',', '.')) || 0;
  const update = (i: number, key: 'kg' | 'reps', v: string) => {
    setSaved(false);
    setRows((r) => r.map((x, j) => (j === i ? { ...x, [key]: v.replace(/[^0-9.,]/g, '') } : x)));
  };
  const save = () => {
    const sets = rows.map((r) => ({ kg: num(r.kg), reps: Math.round(num(r.reps)) }));
    const record = s.logSets(quest, sets, allQuests);
    setSaved(true);
    if (record) {
      const best = sets.filter((x) => x.reps > 0).sort((a, b) => setScore(b) - setScore(a))[0];
      onRecord({ date: s.today, id: quest.id, title: quest.title, set: best });
    }
  };
  return (
    <View style={styles.logger}>
      <Text style={styles.loggerNote}>
        {last ? `Last time: ${last.sets.map(fmt).join(', ')}. ` : ''}
        {plan.note}
      </Text>
      <View style={styles.setHead}>
        <Text style={[styles.setLabel, { width: 44 }]}>Set</Text>
        <Text style={[styles.setLabel, { flex: 1 }]}>kg</Text>
        <Text style={[styles.setLabel, { flex: 1 }]}>Reps</Text>
      </View>
      {rows.map((r, i) => (
        <View key={i} style={styles.setRow}>
          <Text style={[styles.setNum, { width: 44 }]}>{i + 1}</Text>
          <TextInput
            value={r.kg}
            onChangeText={(v) => update(i, 'kg', v)}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={colors.muted}
            style={styles.input}
            accessibilityLabel={`Set ${i + 1} weight in kilograms`}
          />
          <TextInput
            value={r.reps}
            onChangeText={(v) => update(i, 'reps', v)}
            keyboardType="number-pad"
            placeholder="0"
            placeholderTextColor={colors.muted}
            style={styles.input}
            accessibilityLabel={`Set ${i + 1} reps`}
          />
        </View>
      ))}
      <View style={styles.loggerActions}>
        <Pressable onPress={() => setRows((x) => [...x, { ...x[x.length - 1] }])} accessibilityRole="button" style={({ pressed }) => [styles.smallBtn, pressed && { opacity: 0.7 }]}>
          <Text style={styles.smallBtnText}>Add set</Text>
        </Pressable>
        <Pressable onPress={save} accessibilityRole="button" style={({ pressed }) => [styles.smallBtn, styles.saveBtn, pressed && { opacity: 0.8 }]}>
          <Text style={[styles.smallBtnText, { color: colors.bg }]}>{saved ? 'Saved' : 'Save sets'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** A new personal record: earned and rare, so it gets a moment. */
export function RecordModal({ record, onClose }: { record: Record_ | null; onClose: () => void }) {
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!record) return;
    sfx.play('levelup');
    success();
  }, [record]);
  if (!record) return null;
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={`New personal record on ${record.title}. Tap to continue.`}>
        <Animated.View
          style={{
            width: '100%',
            maxWidth: 360,
            animationName: reduced ? { from: { opacity: 0 }, to: { opacity: 1 } } : { from: { opacity: 0, transform: [{ scale: 0.92 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } },
            animationDuration: '420ms',
            animationTimingFunction: 'ease-out',
          }}
        >
          <Panel title="New Record" accent={colors.gold}>
            <Text style={styles.rankKicker}>{record.title}</Text>
            {reduced ? null : <LottieMoment name="record" fit="contain" style={styles.recordFx} />}
            <Text style={styles.recordNum}>{fmt(record.set)}</Text>
            <Flourish color={colors.gold} width={200} />
            <Text style={styles.rankSub}>Stronger than you have ever been on this lift.</Text>
            <Text style={styles.tap}>Tap to continue</Text>
          </Panel>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sub: { ...type.sub, color: colors.muted, marginTop: 2 },
  chestRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg, marginBottom: space.md },
  chestHead: { ...type.body, color: colors.text },
  chestBig: { fontFamily: fonts.displayHeavy, fontSize: 28 },
  chestTitle: { ...type.body, color: colors.gold, marginTop: 2 },
  flameRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md },
  flameNum: { fontFamily: fonts.display, fontSize: 16 },
  trialName: { ...type.title, color: colors.text },
  trialTask: { ...type.sub, color: colors.textDim, marginTop: 4 },
  backdrop: { flex: 1, backgroundColor: 'rgba(7,5,13,0.86)', alignItems: 'center', justifyContent: 'center', padding: space.xl },
  recordFx: { width: 96, height: 96, alignSelf: 'center', marginTop: space.sm },
  badgeFx: { position: 'absolute', width: 300, height: 300 },
  rankKicker: { fontFamily: fonts.displayRegular, fontSize: 13, letterSpacing: 1.2, color: colors.gold, textAlign: 'center' },
  rankTitle: { fontFamily: fonts.displayHeavy, fontSize: 40, color: colors.text, textAlign: 'center' },
  rankSub: { ...type.body, color: colors.textDim, textAlign: 'center', marginVertical: space.sm },
  recordNum: { fontFamily: fonts.displayHeavy, fontSize: 34, color: colors.text, textAlign: 'center', marginVertical: space.lg },
  tap: { ...type.sub, color: colors.muted, textAlign: 'center', marginTop: space.md },
  logger: { paddingHorizontal: space.md, paddingBottom: space.md, gap: space.xs },
  loggerNote: { fontSize: 12, fontWeight: '600', color: colors.gold, marginBottom: space.xs },
  setHead: { flexDirection: 'row', gap: space.sm },
  setLabel: { fontSize: 12, fontWeight: '600', color: colors.muted },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  setNum: { fontFamily: fonts.display, fontSize: 15, color: colors.textDim },
  input: { flex: 1, minWidth: 0, width: 0, minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: space.md, color: colors.text, fontSize: 17, backgroundColor: colors.bgRaised },
  loggerActions: { flexDirection: 'row', gap: space.sm, marginTop: space.sm },
  smallBtn: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderHi },
  saveBtn: { backgroundColor: colors.primary, borderColor: colors.primary },
  smallBtnText: { fontSize: 15, fontWeight: '700', color: colors.glow },
});
