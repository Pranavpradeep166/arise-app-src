import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Bar, Label, Panel, PressScale } from '../components/ui';
import { SKILLS, Skill, focusAt, learningProgress, skillProgress } from '../lib/skills';
import { useStore } from '../lib/store';
import { colors, fonts, space, type } from '../lib/theme';

/** The developer skill path: ranked skills, what's done, and what today's Mind quests cover. */
export default function SkillsRoute() {
  const insets = useSafeAreaInsets();
  const s = useStore();
  const p = learningProgress(s.done);
  const before = learningProgress(s.done, s.today); // today's quests are picked from days before today
  const current = focusAt(before.focus);
  const progress = skillProgress(s.done);
  const dsaTopics = SKILLS[0].topics;
  const [open, setOpen] = useState<string | null>(current.skill);

  return (
    <View style={[styles.root, { paddingTop: insets.top || space.md }]}>
      <View style={styles.bar}>
        <Text style={styles.title} accessibilityRole="header">
          Skill Path
        </Text>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.done} accessibilityRole="button">
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}>
        <Text style={styles.intro}>
          Ranked by what top companies hire full-stack Node and React developers for. Each day: one DSA set and one 45-minute
          focus block. On Sunday the focus block becomes a 90-minute milestone build. These are bonus quests: they earn INT, and skipping them never breaks your streak or adds a penalty. The topic just waits for you.
        </Text>

        <Panel title="Now Studying" accent={colors.arcane} style={{ marginTop: space.xl }}>
          <Label style={{ color: colors.arcane }}>{current.skillObj.name}</Label>
          <Text style={styles.now}>{current.topic}</Text>
          <Text style={styles.nowSub}>DSA pattern: {dsaTopics[before.dsa % dsaTopics.length]}</Text>
          <View style={styles.totals}>
            <Total n={p.focus} label="Focus blocks" />
            <Total n={p.dsa} label="DSA days" />
            <Total n={p.milestones} label="Builds" />
          </View>
        </Panel>

        {SKILLS.map((sk, i) => (
          <SkillCard
            key={sk.id}
            rank={i + 1}
            skill={sk}
            done={progress[sk.id].done}
            total={progress[sk.id].total}
            dsaCount={sk.id === 'dsa' ? p.dsa : undefined}
            current={sk.id === current.skill}
            open={open === sk.id}
            onToggle={() => setOpen(open === sk.id ? null : sk.id)}
          />
        ))}

        <Text style={styles.foot}>
          Ranking based on 2025–26 hiring signals: big-tech interview loops (DSA, system design, new AI-assisted rounds),
          the Stack Overflow 2025 survey (Node, React, Postgres, Docker) and full-stack job postings.
        </Text>
      </ScrollView>
    </View>
  );
}

function Total({ n, label }: { n: number; label: string }) {
  return (
    <View style={{ flex: 1 }} accessible accessibilityLabel={`${label}: ${n}`}>
      <Text style={styles.totalNum}>{n}</Text>
      <Text style={styles.totalLabel}>{label}</Text>
    </View>
  );
}

function SkillCard({
  rank,
  skill,
  done,
  total,
  dsaCount,
  current,
  open,
  onToggle,
}: {
  rank: number;
  skill: Skill;
  done: number;
  total: number;
  dsaCount?: number;
  current: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const complete = done >= total;
  const accent = current ? colors.arcane : complete ? colors.gold : colors.border;
  // DSA cycles through its patterns; show progress within the current round.
  const doneIn = (i: number) => (dsaCount != null ? i < dsaCount % skill.topics.length || dsaCount >= total : i < done);
  return (
    <PressScale
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${rank}. ${skill.name}, ${done} of ${total} done`}
      style={[styles.card, { borderColor: accent }]}
    >
      <View style={styles.cardHead}>
        <Text style={[styles.rank, current && { color: colors.arcane }]}>{rank}</Text>
        <View style={{ flex: 1 }}>
          <Text style={styles.skillName}>{skill.name}</Text>
          <Text style={styles.why}>{skill.why}</Text>
        </View>
      </View>
      <View style={styles.progressRow}>
        <View style={{ flex: 1 }}>
          <Bar value={done / total} color={complete ? colors.gold : colors.arcane} height={6} />
        </View>
        <Text style={styles.count}>
          {done}/{total}
        </Text>
      </View>
      {current ? <Text style={styles.current}>Studying now</Text> : null}

      {open ? (
        <View style={{ marginTop: space.md }}>
          {skill.topics.map((t, i) => (
            <View key={t} style={styles.topic}>
              <Svg width={12} height={12} viewBox="0 0 12 12">
                <Path d="M6,0 L12,6 L6,12 L0,6 Z" stroke={colors.arcane} strokeWidth={1.2} fill={doneIn(i) ? colors.arcane : 'none'} />
              </Svg>
              <Text style={[styles.topicText, doneIn(i) && { color: colors.muted }]}>{t}</Text>
            </View>
          ))}
          <Text style={styles.milestone}>Milestone: {skill.milestone}</Text>
        </View>
      ) : null}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, paddingTop: space.sm },
  title: { ...type.display, fontSize: 30, color: colors.text, flex: 1 },
  done: { minHeight: 44, justifyContent: 'center' },
  doneText: { fontSize: 17, fontWeight: '600', color: colors.primary },
  scroll: { paddingHorizontal: space.lg },
  intro: { ...type.sub, fontSize: 15, lineHeight: 21, color: colors.textDim, marginTop: space.sm },
  now: { ...type.title, color: colors.text, marginTop: 4 },
  nowSub: { ...type.sub, color: colors.textDim, marginTop: 4 },
  totals: { flexDirection: 'row', marginTop: space.lg },
  totalNum: { fontFamily: fonts.display, fontSize: 22, color: colors.arcane, ...type.num },
  totalLabel: { ...type.sub, fontSize: 12, color: colors.muted },
  card: { marginTop: space.md, padding: space.lg, borderWidth: 1, backgroundColor: 'rgba(18,13,31,0.85)' },
  cardHead: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  rank: { fontFamily: fonts.displayHeavy, fontSize: 22, color: colors.muted, width: 28, ...type.num },
  skillName: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  why: { ...type.sub, color: colors.textDim, marginTop: 2 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.md },
  count: { ...type.sub, ...type.num, color: colors.textDim, minWidth: 44, textAlign: 'right' },
  current: { fontFamily: fonts.displayRegular, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', color: colors.arcane, marginTop: space.sm },
  topic: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 6 },
  topicText: { ...type.sub, fontSize: 14, color: colors.text, flex: 1 },
  milestone: { ...type.sub, color: colors.gold, marginTop: space.sm },
  foot: { ...type.sub, color: colors.muted, marginTop: space.xl, textAlign: 'center' },
});
