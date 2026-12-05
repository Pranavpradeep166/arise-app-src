import * as Haptics from 'expo-haptics';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Bar, Group, Panel } from '../components/ui';
import { parseDay, rankFor } from '../lib/game';
import { Feel } from '../lib/adaptive';
import { Quest, QuestKind } from '../lib/quests';
import { DAY_CLEAR_BONUS, useStore, useTodayPlan } from '../lib/store';
import { colors, glow, space, type } from '../lib/theme';

const SECTION: { kind: QuestKind; title: string; accent: string }[] = [
  { kind: 'penalty', title: 'Penalty', accent: colors.danger },
  { kind: 'training', title: 'Training', accent: colors.primary },
  { kind: 'recovery', title: 'Recovery', accent: colors.success },
  { kind: 'nutrition', title: 'Fuel', accent: colors.violet },
];
const ACCENT = Object.fromEntries(SECTION.map((x) => [x.kind, x.accent])) as Record<QuestKind, string>;

export function QuestScreen() {
  const s = useStore();
  const plan = useTodayPlan();
  if (!plan || !s.profile) return null;

  const done = new Set(s.done[s.today] ?? []);
  const ordered = SECTION.flatMap(({ kind }) => plan.quests.filter((q) => q.kind === kind));
  const completed = plan.quests.filter((q) => done.has(q.id)).length;
  const cleared = s.cleared.includes(s.today);
  const rank = rankFor(s.level.level);
  const dateLabel = parseDay(s.today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const heroAccent = cleared ? colors.gold : colors.primary;

  const toggle = (q: Quest) => {
    if (Platform.OS !== 'web') Haptics.impactAsync(done.has(q.id) ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
    s.toggleQuest(q, plan.quests);
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {/* Header: who, when, where you stand */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.date}>{dateLabel}</Text>
          <Text style={styles.name} numberOfLines={1}>
            {s.profile.name || 'Hunter'}
          </Text>
        </View>
        <View style={styles.rankWrap} accessible accessibilityLabel={`Rank ${rank.rank}, ${rank.title}`}>
          <View style={[styles.rankBadge, glow(colors.primary, 0.5)]}>
            <Text style={styles.rankLetter}>{rank.rank}</Text>
          </View>
        </View>
      </View>

      <View style={styles.levelRow}>
        <Text style={styles.levelText}>Level {s.level.level}</Text>
        <View style={{ flex: 1 }}>
          <Bar value={s.level.into / s.level.needed} height={4} />
        </View>
        <Text style={styles.xpText}>
          {s.level.into} / {s.level.needed} XP
        </Text>
      </View>
      <View style={styles.metaRow}>
        <Text style={styles.meta}>{s.streak > 0 ? `🔥 ${s.streak}-day streak` : 'Clear today to start a streak'}</Text>
        <Text style={[styles.meta, { color: colors.textDim }]}>{rank.title}</Text>
      </View>

      {/* Hero: today's quest, one segment per task */}
      <Panel accent={heroAccent} style={{ marginTop: space.xl }}>
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.kicker, { color: heroAccent }]}>{cleared ? 'Quest cleared' : 'Daily quest'}</Text>
            <Text style={styles.dayName}>{plan.dayName}</Text>
            <Text style={styles.daySub}>{plan.subtitle}</Text>
          </View>
          <Text style={styles.counter} accessibilityLabel={`${completed} of ${plan.quests.length} quests complete`}>
            {completed}
            <Text style={styles.counterOf}>/{plan.quests.length}</Text>
          </Text>
        </View>

        <View style={styles.segments} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {ordered.map((q) => {
            const c = cleared ? colors.gold : ACCENT[q.kind];
            return <View key={q.id} style={[styles.segment, done.has(q.id) && { backgroundColor: c, ...glow(c, 0.9) }]} />;
          })}
        </View>

        {plan.note ? (
          <View style={[styles.note, { borderColor: plan.mode === 'deload' || plan.mode === 'comeback' ? `${colors.gold}55` : colors.hairline }]}>
            <Text style={styles.noteText}>{plan.note}</Text>
          </View>
        ) : null}

        <Text style={[styles.bonus, cleared && { color: colors.gold }]}>
          {cleared ? `+${DAY_CLEAR_BONUS} XP bonus earned` : `Clear every quest for +${DAY_CLEAR_BONUS} XP`}
        </Text>
        {s.missedYesterday && !cleared ? (
          <Text style={styles.warning}>You missed yesterday, so a penalty quest was added.</Text>
        ) : null}
      </Panel>

      {SECTION.map(({ kind, title, accent }) => {
        const qs = plan.quests.filter((q) => q.kind === kind);
        if (!qs.length) return null;
        const left = qs.filter((q) => !done.has(q.id)).length;
        return (
          <View key={kind} style={{ marginTop: space.xl }}>
            <View style={styles.sectionHead} accessibilityRole="header">
              <Text style={[styles.sectionTitle, { color: accent }]}>{title}</Text>
              <Text style={styles.sectionCount}>{left === 0 ? 'Done' : `${left} left`}</Text>
            </View>
            <Group>
              {qs.map((q) => (
                <QuestRow key={q.id} quest={q} done={done.has(q.id)} accent={accent} onPress={() => toggle(q)} />
              ))}
            </Group>
            {kind === 'training' && left === 0 ? <RateSession feel={s.adaptive.feel[s.today]} onRate={s.rateSession} /> : null}
          </View>
        );
      })}

      <Text style={styles.footer}>Consistency beats intensity.</Text>
    </ScrollView>
  );
}

function QuestRow({ quest, done, accent, onPress }: { quest: Quest; done: boolean; accent: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceHi }]}
    >
      <View style={[styles.check, { borderColor: done ? accent : colors.borderHi }, done && { backgroundColor: accent, ...glow(accent, 0.7) }]}>
        {done ? <Text style={styles.checkMark}>✓</Text> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, done && styles.rowTitleDone]}>{quest.title}</Text>
        <Text style={styles.rowDetail}>{quest.detail}</Text>
        {quest.focus ? <Text style={[styles.focus, { color: accent }]}>{quest.focus}</Text> : null}
        {quest.cue && !done ? <Text style={styles.cue}>{quest.cue}</Text> : null}
      </View>
      <View style={styles.reward}>
        <Text style={[styles.rowXp, { color: done ? accent : colors.text }]}>+{quest.xp}</Text>
        <Text style={styles.rowStat}>{quest.stat}</Text>
      </View>
    </Pressable>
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
    <View style={styles.rate}>
      <Text style={styles.rateTitle}>How did this session feel?</Text>
      <View style={styles.rateRow} accessibilityRole="radiogroup">
        {FEELS.map((f) => {
          const on = feel === f.key;
          return (
            <Pressable
              key={f.key}
              onPress={() => {
                if (Platform.OS !== 'web') Haptics.selectionAsync();
                onRate(f.key);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityHint={f.hint}
              style={[styles.rateBtn, on && { borderColor: colors.primary, backgroundColor: `${colors.primary}1F` }]}
            >
              <Text style={[styles.rateLabel, on && { color: colors.primary }]}>{f.label}</Text>
              <Text style={styles.rateHint}>{f.hint}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.rateAfter}>{feel ? AFTER[feel] : 'Your answer sets the load for next time.'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { marginTop: space.md, borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingVertical: 10, paddingHorizontal: space.md, backgroundColor: colors.slab },
  noteText: { ...type.sub, color: colors.textDim },
  cue: { fontSize: 12, fontWeight: '600', color: colors.gold, marginTop: 4 },
  rate: { marginTop: space.md, padding: space.lg, borderRadius: 16, backgroundColor: colors.slab, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.hairline },
  rateTitle: { ...type.body, color: colors.text },
  rateRow: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
  rateBtn: { flex: 1, minHeight: 64, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: space.sm, justifyContent: 'center' },
  rateLabel: { fontSize: 14, fontWeight: '700', color: colors.text },
  rateHint: { fontSize: 11, color: colors.muted, marginTop: 2 },
  rateAfter: { ...type.sub, color: colors.muted, marginTop: space.md },
  scroll: { paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: 140 },

  header: { flexDirection: 'row', alignItems: 'center' },
  date: { ...type.section, color: colors.muted },
  name: { ...type.display, color: colors.text, marginTop: 2 },
  // A rotated square needs ~1.42x its side, so this box keeps the badge inside the 16pt margin.
  rankWrap: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center', marginLeft: space.md },
  rankBadge: {
    width: 42,
    height: 42,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    transform: [{ rotate: '45deg' }],
  },
  rankLetter: { fontSize: 20, fontWeight: '800', color: colors.primary, transform: [{ rotate: '-45deg' }] },

  levelRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.lg },
  levelText: { ...type.section, ...type.num, color: colors.primary, fontWeight: '700' },
  xpText: { ...type.section, ...type.num, color: colors.muted },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space.sm, marginTop: space.sm },
  meta: { ...type.section, color: colors.muted },

  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  kicker: { ...type.section, fontWeight: '700' },
  dayName: { ...type.title, color: colors.text, marginTop: 4 },
  daySub: { ...type.sub, color: colors.textDim, marginTop: 2 },
  counter: { fontSize: 44, fontWeight: '800', letterSpacing: -1.5, lineHeight: 48, color: colors.text, ...type.num },
  counterOf: { fontSize: 20, fontWeight: '700', letterSpacing: 0, color: colors.muted },
  segments: { flexDirection: 'row', gap: 4, marginTop: space.lg },
  segment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.surfaceHi },
  bonus: { ...type.sub, color: colors.muted, marginTop: space.md },
  warning: { ...type.sub, color: colors.danger, marginTop: space.sm },

  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: space.sm, paddingHorizontal: 4 },
  sectionTitle: { ...type.section, fontSize: 15, fontWeight: '700' },
  sectionCount: { ...type.section, ...type.num, color: colors.muted },

  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 14, paddingHorizontal: space.lg, minHeight: 60 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  checkMark: { color: colors.bg, fontWeight: '900', fontSize: 14 },
  rowTitle: { ...type.body, color: colors.text },
  rowTitleDone: { color: colors.muted },
  rowDetail: { ...type.sub, color: colors.muted, marginTop: 2 },
  focus: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  reward: { alignItems: 'flex-end', minWidth: 40 },
  rowXp: { fontSize: 16, fontWeight: '700', ...type.num },
  rowStat: { fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 1 },

  footer: { ...type.sub, color: colors.muted, textAlign: 'center', marginTop: space.xxl },
});
