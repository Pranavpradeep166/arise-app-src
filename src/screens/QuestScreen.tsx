import * as Haptics from 'expo-haptics';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Bar, Label, Mono, Panel } from '../components/ui';
import { parseDay, rankFor } from '../lib/game';
import { Quest, QuestKind } from '../lib/quests';
import { DAY_CLEAR_BONUS, useStore, useTodayPlan } from '../lib/store';
import { colors, fonts, glow, radius, space } from '../lib/theme';

const SECTION: { kind: QuestKind; title: string; accent: string }[] = [
  { kind: 'penalty', title: 'PENALTY ZONE', accent: colors.danger },
  { kind: 'training', title: 'TRAINING', accent: colors.primary },
  { kind: 'recovery', title: 'RECOVERY', accent: colors.success },
  { kind: 'nutrition', title: 'FUEL', accent: colors.violet },
];

export function QuestScreen() {
  const s = useStore();
  const plan = useTodayPlan();
  if (!plan || !s.profile) return null;

  const done = new Set(s.done[s.today] ?? []);
  const completed = plan.quests.filter((q) => done.has(q.id)).length;
  const progress = completed / plan.quests.length;
  const cleared = s.cleared.includes(s.today);
  const rank = rankFor(s.level.level);
  const dateLabel = parseDay(s.today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });

  const toggle = (q: Quest) => {
    if (Platform.OS !== 'web') Haptics.impactAsync(done.has(q.id) ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Medium);
    s.toggleQuest(q, plan.quests);
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Label>{dateLabel}</Label>
          <Text style={styles.hello}>{s.profile.name || 'Hunter'}</Text>
        </View>
        <View style={[styles.rankBadge, glow(colors.primary, 0.6)]}>
          <Mono style={styles.rankLetter}>{rank.rank}</Mono>
        </View>
      </View>

      {/* Level strip */}
      <View style={styles.levelRow}>
        <Mono style={styles.levelText}>LV.{s.level.level}</Mono>
        <View style={{ flex: 1 }}>
          <Bar value={s.level.into / s.level.needed} />
        </View>
        <Mono style={styles.xpText}>
          {s.level.into}/{s.level.needed}
        </Mono>
      </View>
      <View style={styles.metaRow}>
        <Label>🔥 {s.streak} day streak</Label>
        <Label>{rank.title}</Label>
      </View>

      {/* Daily quest card */}
      <Panel title="DAILY QUEST" accent={cleared ? colors.gold : colors.primary} style={{ marginTop: space.lg }}>
        <Text style={styles.dayName}>{plan.dayName}</Text>
        <Text style={styles.daySub}>{plan.subtitle}</Text>
        <View style={{ marginTop: space.lg, gap: 6 }}>
          <Bar value={progress} color={cleared ? colors.gold : colors.primary} height={10} />
          <View style={styles.metaRow}>
            <Label>
              {completed}/{plan.quests.length} complete
            </Label>
            <Label style={{ color: cleared ? colors.gold : colors.muted }}>
              {cleared ? 'QUEST CLEARED' : `+${DAY_CLEAR_BONUS} XP bonus on clear`}
            </Label>
          </View>
        </View>
        {s.missedYesterday && !cleared ? (
          <Text style={styles.warning}>⚠ You missed yesterday. A penalty quest has been added.</Text>
        ) : null}
      </Panel>

      {SECTION.map(({ kind, title, accent }) => {
        const qs = plan.quests.filter((q) => q.kind === kind);
        if (!qs.length) return null;
        return (
          <View key={kind} style={{ marginTop: space.xl }}>
            <View style={styles.sectionHead}>
              <View style={[styles.dot, { backgroundColor: accent }, glow(accent, 0.9)]} />
              <Label style={{ color: accent }}>{title}</Label>
            </View>
            <View style={{ gap: space.sm }}>
              {qs.map((q) => (
                <QuestRow key={q.id} quest={q} done={done.has(q.id)} accent={accent} onPress={() => toggle(q)} />
              ))}
            </View>
          </View>
        );
      })}

      <Text style={styles.footer}>The System rewards consistency, not intensity.</Text>
    </ScrollView>
  );
}

function QuestRow({ quest, done, accent, onPress }: { quest: Quest; done: boolean; accent: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        done && { borderColor: `${accent}66`, backgroundColor: `${accent}0F` },
        pressed && { transform: [{ scale: 0.985 }] },
      ]}
    >
      <View style={[styles.check, { borderColor: done ? accent : colors.borderHi }, done && { backgroundColor: accent, ...glow(accent, 0.8) }]}>
        {done ? <Text style={styles.checkMark}>✓</Text> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, done && styles.rowTitleDone]}>{quest.title}</Text>
        <Text style={styles.rowDetail}>{quest.detail}</Text>
        {quest.focus ? <Label style={{ marginTop: 4, color: `${accent}CC`, fontSize: 10 }}>{quest.focus}</Label> : null}
      </View>
      <View style={{ alignItems: 'flex-end' }}>
        <Mono style={[styles.rowXp, { color: done ? accent : colors.textDim }]}>+{quest.xp}</Mono>
        <Label style={{ fontSize: 9 }}>{quest.stat}</Label>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: space.lg, paddingBottom: 140 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: space.lg },
  hello: { color: colors.text, fontSize: 30, fontWeight: '800', letterSpacing: 0.5, marginTop: 2 },
  rankBadge: {
    width: 52,
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    transform: [{ rotate: '45deg' }],
  },
  rankLetter: { fontSize: 22, fontWeight: '800', color: colors.primary, transform: [{ rotate: '-45deg' }] },
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  levelText: { color: colors.primary, fontWeight: '800', fontSize: 15 },
  xpText: { color: colors.muted, fontSize: 11 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  dayName: { color: colors.text, fontSize: 24, fontWeight: '800' },
  daySub: { color: colors.textDim, fontSize: 14, marginTop: 2 },
  warning: { color: colors.danger, marginTop: space.md, fontSize: 13 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.sm },
  dot: { width: 6, height: 6, borderRadius: 3 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  check: { width: 26, height: 26, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  checkMark: { color: colors.bg, fontWeight: '900', fontSize: 15 },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  rowTitleDone: { color: colors.textDim, textDecorationLine: 'line-through' },
  rowDetail: { color: colors.muted, fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  rowXp: { fontWeight: '800', fontSize: 14 },
  footer: { fontFamily: fonts.mono, color: colors.muted, textAlign: 'center', marginTop: space.xxl, fontSize: 11, letterSpacing: 1 },
});
