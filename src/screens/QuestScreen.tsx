import { DailyChest, RecordModal, SetLogger, StreakFlame, TrialCard } from '../components/Motivation';
import { SystemBriefing } from '../components/SystemBriefing';
import { DailyHabits } from '../components/Habits';
import { QuestTiles, Tile } from '../components/QuestTiles';
import { EMERGENCY_UNTIL, clock, emergencyFor, emergencyState, EMERGENCY_FROM } from '../lib/emergency';
import { EmergencyQuest, FeelingDown, SupportLine } from '../components/Boosts';
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { router } from 'expo-router';
import { ExerciseList } from '../components/ExerciseList';
import { Flourish, Group, NeonPath, Panel, PressScale } from '../components/ui';
import { Feel, Mode } from '../lib/adaptive';
import { LiftSession, setScore, suggestSets } from '../lib/progress';
import { parseDay } from '../lib/game';
import { Quest, QuestKind, required } from '../lib/quests';
import { sfx } from '../lib/sfx';
import { DAY_CLEAR_BONUS, Record_, useStore, useTodayPlan, useWeekPlan } from '../lib/store';
import { colors, fonts, space, type } from '../lib/theme';

const SECTION: { kind: QuestKind; title: string; accent: string }[] = [
  { kind: 'penalty', title: 'Penalty', accent: colors.danger },
  { kind: 'training', title: 'Training', accent: colors.primary },
  { kind: 'mind', title: 'Mind · Bonus', accent: colors.arcane },
  { kind: 'recovery', title: 'Recovery', accent: colors.success },
  { kind: 'nutrition', title: 'Fuel', accent: colors.azure },
];
const ACCENT = Object.fromEntries(SECTION.map((x) => [x.kind, x.accent])) as Record<QuestKind, string>;

export function QuestScreen() {
  const s = useStore();
  const plan = useTodayPlan();
  const week = useWeekPlan();
  // Which quest just earned XP; the key re-triggers the pop animation on every completion.
  const [pop, setPop] = useState<{ id: string; key: number } | null>(null);
  const [logging, setLogging] = useState<string | null>(null); // training quest whose sets are open
  const [record, setRecord] = useState<Record_ | null>(null);
  const scroller = useRef<{ scrollTo: (o: { y: number; animated: boolean }) => void; getInnerViewNode: () => unknown } | null>(null);
  // Sections are measured when a tile is tapped, since content above them changes size as you tick things.
  type Measurable = { measureLayout: (rel: unknown, ok: (x: number, y: number) => void, fail?: () => void) => void };
  const nodes = useRef<Record<string, Measurable | null>>({});
  const at = (key: string) => (el: unknown) => {
    nodes.current[key] = el as Measurable | null;
  };
  if (!plan || !s.profile) return null;

  const done = new Set(s.done[s.today] ?? []);
  const must = required(plan.quests);
  const ordered = SECTION.flatMap(({ kind }) => must.filter((q) => q.kind === kind));
  const completed = must.filter((q) => done.has(q.id)).length;
  const cleared = s.cleared.includes(s.today);
  const heroAccent = cleared ? colors.gold : colors.primary;

  const count = (kinds: QuestKind[]) => {
    const qs = plan.quests.filter((q) => kinds.includes(q.kind));
    return { done: qs.filter((q) => done.has(q.id)).length, total: qs.length };
  };
  const ticked = new Set(s.habitLog[s.today] ?? []);
  const em = s.ai.device ? emergencyFor(s.today, s.ai.device) : null;
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const emDone = !!em && done.has(em.quest.id);
  const emNote = emDone
    ? `Cleared: +${em!.quest.xp} XP`
    : em && emergencyState(em, nowMin) === 'open'
      ? `Active now: ${em.quest.title}, double XP`
      : em && emergencyState(em, nowMin) === 'expired'
        ? 'Closed for today'
        : nowMin < EMERGENCY_UNTIL
          ? `May strike between ${clock(EMERGENCY_FROM)} and ${clock(EMERGENCY_UNTIL)}`
          : 'Quiet for today';
  const tiles: Tile[] = [
    { key: 'training', icon: 'strength', label: 'Strength', ...count(['training']), note: 'Rest day', accent: colors.primary },
    { key: 'mind', icon: 'mind', label: 'Intelligence', ...count(['mind']), note: 'No study today', accent: colors.arcane },
    { key: 'habits', icon: 'discipline', label: 'Discipline', done: s.habits.filter((h) => ticked.has(h.id)).length, total: s.habits.length, accent: colors.gold },
    { key: plan.quests.some((q) => q.kind === 'recovery') ? 'recovery' : 'nutrition', icon: 'fuel', label: 'Fuel & Recovery', ...count(['recovery', 'nutrition']), note: 'Nothing today', accent: colors.azure },
    { key: 'emergency', icon: 'emergency', label: 'Emergency Quests', done: 0, total: 0, note: emNote, accent: colors.danger, wide: true },
  ] as Tile[]; // always all five, so the grid stays even (Strength shows "Rest day" on Sunday)
  const jump = (key: string) => {
    const node = nodes.current[key];
    const inner = scroller.current?.getInnerViewNode();
    if (!node || !inner) return;
    node.measureLayout(inner, (_x, y) => scroller.current?.scrollTo({ y: Math.max(0, y - 12), animated: true }), () => {});
  };

  const toggle = (q: Quest) => {
    const completing = !done.has(q.id);
    if (completing) {
      const clears = q.kind !== 'mind' && must.every((x) => x.id === q.id || done.has(x.id));
      sfx.play('complete');
      if (Platform.OS !== 'web') {
        if (clears) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
      setPop((p) => ({ id: q.id, key: (p?.key ?? 0) + 1 }));
    } else if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    s.toggleQuest(q, plan.quests);
  };

  return (
    <ScrollView ref={scroller as never} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.date}>{parseDay(s.today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
      <View style={styles.titleRow}>
        <Text style={[styles.title, { flex: 1 }]} accessibilityRole="header">
          Quests
        </Text>
        <PlanLink />
      </View>

      <Panel title={cleared ? 'Quest Cleared' : 'Daily Quest'} accent={heroAccent} style={{ marginTop: space.lg }}>
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.dayName}>{plan.dayName}</Text>
            <Text style={styles.daySub}>{plan.subtitle}</Text>
          </View>
          <Text style={styles.counter} accessibilityLabel={`${completed} of ${must.length} quests complete`}>
            {completed}
            <Text style={styles.counterOf}>/{must.length}</Text>
          </Text>
        </View>

        <View style={styles.segments} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {ordered.map((q) => {
            const c = cleared ? colors.gold : ACCENT[q.kind];
            return <View key={q.id} style={[styles.segment, done.has(q.id) && { backgroundColor: c, borderColor: c }]} />;
          })}
        </View>

        {plan.note ? (
          <View style={[styles.note, { borderColor: plan.mode === 'deload' || plan.mode === 'comeback' ? `${colors.gold}66` : colors.border }]}>
            <Text style={styles.noteText}>{plan.note}</Text>
          </View>
        ) : null}

        <Text style={[styles.bonus, cleared && { color: colors.gold }]}>
          {cleared ? `+${DAY_CLEAR_BONUS} XP bonus earned` : `Clear every quest for +${DAY_CLEAR_BONUS} XP · Mind is a bonus`}
        </Text>
        {s.missedYesterday && !cleared ? <Text style={styles.warning}>You missed yesterday, so a penalty quest was added.</Text> : null}
        <SupportLine />
        <StreakFlame />
      </Panel>

      <QuestTiles tiles={tiles} onJump={jump} />

      <View ref={at('emergency')}>
        <EmergencyQuest allQuests={plan.quests} />
      </View>
      <DailyChest />
      <TrialCard />
      <SystemBriefing />
      <FeelingDown />

      {!plan.isTraining && week?.next ? (
        <Panel title="Next Session" style={{ marginTop: space.xl }}>
          <Text style={styles.nextWhen}>
            {parseDay(week.next.key).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}
          </Text>
          <Text style={styles.dayName}>{week.next.plan.dayName}</Text>
          <Text style={styles.daySub}>{week.next.plan.subtitle}</Text>
          <ExerciseList items={week.next.plan.quests.filter((q) => q.kind === 'training')} />
        </Panel>
      ) : null}

      {SECTION.map(({ kind, title, accent }) => {
        const qs = plan.quests.filter((q) => q.kind === kind);
        if (!qs.length) return null;
        const left = qs.filter((q) => !done.has(q.id)).length;
        return (
          <View key={kind} style={{ marginTop: space.xl }} ref={at(kind)}>
            <View style={styles.sectionHead} accessibilityRole="header">
              <Svg width={12} height={12} viewBox="0 0 12 12">
                <Path d="M6,0 L12,6 L6,12 L0,6 Z" fill={accent} />
              </Svg>
              <Text style={[styles.sectionTitle, { color: accent }]}>{title}</Text>
              <Text style={styles.sectionCount}>{left === 0 ? 'Done' : `${left} left`}</Text>
            </View>
            <Group>
              {qs.map((q) => (
                <View key={q.id}>
                  <QuestRow quest={q} done={done.has(q.id)} accent={accent} onPress={() => toggle(q)} popKey={pop?.id === q.id ? pop.key : null} target={kind === 'training' ? targetFor(s.lifts[q.id], s.today, q.detail, plan.mode) : undefined} />
                  {kind === 'training' ? (
                    <>
                      <PressScale
                        onPress={() => setLogging(logging === q.id ? null : q.id)}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: logging === q.id }}
                        accessibilityLabel={`Log sets for ${q.title}`}
                        style={styles.logLink}
                      >
                        <Text style={styles.logLinkText}>
                          {logging === q.id ? 'Hide sets' : s.lifts[q.id]?.some((x) => x.date === s.today) ? 'Sets logged · edit' : 'Log sets'}
                        </Text>
                      </PressScale>
                      {logging === q.id ? <SetLogger quest={q} mode={plan.mode} allQuests={plan.quests} onRecord={setRecord} /> : null}
                    </>
                  ) : null}
                </View>
              ))}
            </Group>
            {kind === 'mind' ? (
              <PressScale onPress={() => router.push('/skills')} accessibilityRole="button" style={styles.skillLink}>
                <Text style={styles.skillLinkText}>Open skill path ›</Text>
              </PressScale>
            ) : null}
            {kind === 'training' && left === 0 ? <RateSession feel={s.adaptive.feel[s.today]} onRate={s.rateSession} /> : null}
          </View>
        );
      })}

      <View ref={at('habits')}>
        <DailyHabits />
      </View>

      <RecordModal record={record} onClose={() => setRecord(null)} />
      <View style={{ marginTop: space.xxl }}>
        <Flourish width={180} />
        <Text style={styles.footer}>Consistency beats intensity.</Text>
      </View>
    </ScrollView>
  );
}

/** Opens the full week: every session's exercises, sets and reps. */
export function PlanLink() {
  return (
    <PressScale
      onPress={() => router.push('/plan')}
      accessibilityRole="button"
      accessibilityLabel="Open weekly plan"
      style={styles.planLink}
    >
      <Text style={styles.planLinkText}>Weekly Plan</Text>
    </PressScale>
  );
}

/** Diamond checkbox: hollow when open, filled with a check when done. */
function Check({ done, accent }: { done: boolean; accent: string }) {
  return (
    <Svg width={30} height={30} viewBox="0 0 30 30">
      <NeonPath d="M15,2 L28,15 L15,28 L2,15 Z" color={done ? accent : colors.borderHi} width={1.4} fill={done ? accent : 'transparent'} />
      {done ? <Path d="M9.5,15.5 L13.5,19.5 L20.5,11" stroke={colors.bg} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
    </Svg>
  );
}

/** "+20 XP" floats up and fades: confirms the reward at the moment it's earned. */
function XpPop({ xp, color }: { xp: number; color: string }) {
  const reduced = useReducedMotion();
  return (
    <Animated.Text
      pointerEvents="none"
      style={{
        ...StyleSheet.flatten(styles.pop),
        color,
        animationName: reduced
          ? { from: { opacity: 1 }, to: { opacity: 0 } }
          : {
              from: { opacity: 0, transform: [{ translateY: 4 }, { scale: 0.9 }] },
              '20%': { opacity: 1, transform: [{ translateY: -6 }, { scale: 1 }] },
              to: { opacity: 0, transform: [{ translateY: -30 }, { scale: 1 }] },
            },
        animationDuration: '900ms',
        animationFillMode: 'forwards',
        animationTimingFunction: 'ease-out',
      }}
    >
      +{xp} XP
    </Animated.Text>
  );
}

/** "Target 62.5 kg × 8" from the last logged session and today's mode, or nothing before the first log. */
function targetFor(history: LiftSession[] | undefined, today: string, detail: string, mode: Mode) {
  const last = [...(history ?? [])].reverse().find((h) => h.date !== today);
  if (!last) return undefined;
  const top = suggestSets(last.sets, detail, mode).sets.reduce((a, b) => (setScore(b) > setScore(a) ? b : a));
  return top.kg ? `Target ${+top.kg.toFixed(2)} kg × ${top.reps}` : `Target ${top.reps} reps`;
}

function QuestRow({ quest, done, accent, onPress, popKey, target }: { quest: Quest; done: boolean; accent: string; onPress: () => void; popKey: number | null; target?: string }) {
  return (
    <PressScale
      onPress={onPress}
      sound={false}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={`${quest.title}. ${quest.detail}`}
      accessibilityHint={`Earns ${quest.xp} ${quest.stat} XP`}
      style={styles.row}
    >
      <Check done={done} accent={accent} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, done && styles.rowTitleDone]}>{quest.title}</Text>
        <Text style={styles.rowDetail}>{quest.detail}</Text>
        {quest.focus ? <Text style={[styles.focus, { color: accent }]}>{quest.focus}</Text> : null}
        {(quest.cue || target) && !done ? <Text style={styles.cue}>{[target, quest.cue].filter(Boolean).join(' · ')}</Text> : null}
      </View>
      <View style={styles.reward}>
        <Text style={[styles.rowXp, { color: done ? accent : colors.text }]}>+{quest.xp}</Text>
        <Text style={styles.rowStat}>{quest.stat}</Text>
        {popKey && done ? <XpPop key={popKey} xp={quest.xp} color={accent} /> : null}
      </View>
    </PressScale>
  );
}

const FEELS: { key: Feel; label: string; hint: string }[] = [
  { key: 'easy', label: 'Easy', hint: 'Had 4+ reps left' },
  { key: 'right', label: 'Just right', hint: '1–3 reps left' },
  { key: 'hard', label: 'Too hard', hint: 'Failed or ground out reps' },
];

const AFTER: Record<Feel, string> = {
  easy: 'Next time this workout gets heavier.',
  right: 'Next time, aim for one more rep.',
  hard: 'Next time you repeat these weights. Two hard sessions in a row start a deload week.',
};

/** Shown once every training quest is ticked: how hard was it? Drives next session's load. */
function RateSession({ feel, onRate }: { feel?: Feel; onRate: (f: Feel) => void }) {
  return (
    <Panel title="Report" style={{ marginTop: space.lg }}>
      <Text style={styles.rateTitle}>How did this session feel?</Text>
      <View style={styles.rateRow} accessibilityRole="radiogroup">
        {FEELS.map((f) => {
          const on = feel === f.key;
          return (
            <PressScale
              key={f.key}
              onPress={() => {
                if (Platform.OS !== 'web') Haptics.selectionAsync();
                onRate(f.key);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityHint={f.hint}
              style={[styles.rateBtn, on ? { borderColor: colors.primary, backgroundColor: `${colors.primary}26` } : {}]}
            >
              <Text style={[styles.rateLabel, on && { color: colors.glow }]}>{f.label}</Text>
              <Text style={styles.rateHint}>{f.hint}</Text>
            </PressScale>
          );
        })}
      </View>
      <Text style={styles.rateAfter}>{feel ? AFTER[feel] : 'Your answer sets the load for next time.'}</Text>
    </Panel>
  );
}

const styles = StyleSheet.create({
  logLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginLeft: 58, marginTop: -10, paddingRight: space.md },
  logLinkText: { fontSize: 13, fontWeight: '700', color: colors.primary },
  skillLink: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  skillLinkText: { fontFamily: fonts.display, fontSize: 13, letterSpacing: 1, color: colors.arcane },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  planLink: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderWidth: 1, borderColor: colors.borderHi, backgroundColor: 'rgba(167,123,255,0.1)' },
  planLinkText: { fontFamily: fonts.display, fontSize: 13, letterSpacing: 1, color: colors.glow },
  nextWhen: { fontFamily: fonts.displayRegular, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', color: colors.gold, marginBottom: 4 },
  scroll: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: 140 },
  date: { ...type.section, color: colors.muted },
  title: { ...type.display, color: colors.text, marginTop: 2 },

  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  dayName: { ...type.title, color: colors.text },
  daySub: { ...type.sub, color: colors.textDim, marginTop: 2 },
  counter: { fontFamily: fonts.displayHeavy, fontSize: 42, lineHeight: 48, color: colors.text, ...type.num },
  counterOf: { fontFamily: fonts.display, fontSize: 18, color: colors.muted },
  segments: { flexDirection: 'row', gap: 4, marginTop: space.lg },
  segment: { flex: 1, height: 7, borderRadius: 2, backgroundColor: '#211838', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, transform: [{ skewX: '-20deg' }] },
  note: { marginTop: space.md, borderWidth: 1, borderRadius: 8, paddingVertical: 10, paddingHorizontal: space.md, backgroundColor: colors.bgRaised },
  noteText: { ...type.sub, color: colors.textDim },
  bonus: { ...type.sub, color: colors.muted, marginTop: space.md },
  warning: { ...type.sub, color: colors.danger, marginTop: space.sm },

  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.sm, paddingHorizontal: 4 },
  sectionTitle: { fontFamily: fonts.display, fontSize: 16, letterSpacing: 1, flex: 1 },
  sectionCount: { ...type.section, ...type.num, color: colors.muted },

  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14, paddingHorizontal: space.md, minHeight: 64 },
  rowTitle: { ...type.body, color: colors.text },
  rowTitleDone: { color: colors.muted },
  rowDetail: { ...type.sub, color: colors.muted, marginTop: 2 },
  focus: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  cue: { fontSize: 12, fontWeight: '600', color: colors.gold, marginTop: 4 },
  reward: { alignItems: 'flex-end', minWidth: 44 },
  rowXp: { fontFamily: fonts.display, fontSize: 17, ...type.num },
  rowStat: { fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 1 },
  pop: { position: 'absolute', right: 0, top: -14, width: 80, textAlign: 'right', fontFamily: fonts.displayHeavy, fontSize: 15 },

  rateTitle: { ...type.body, color: colors.text },
  rateRow: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  rateBtn: { flex: 1, minHeight: 64, borderRadius: 10, borderWidth: 1, borderColor: colors.border, padding: space.sm, justifyContent: 'center', backgroundColor: colors.bgRaised },
  rateLabel: { fontFamily: fonts.display, fontSize: 13, color: colors.text },
  rateHint: { fontSize: 11, color: colors.muted, marginTop: 2 },
  rateAfter: { ...type.sub, color: colors.muted, marginTop: space.md },

  footer: { ...type.sub, color: colors.muted, textAlign: 'center', marginTop: space.sm, fontStyle: 'italic' },
});
