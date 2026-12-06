import { router } from 'expo-router';
import { Fragment, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { Bar, Label, Panel, PressScale } from '../components/ui';
import { SKILLS, Skill, SkillId, focusAt, learningProgress, skillProgress } from '../lib/skills';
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

        <SkillTree progress={progress} current={current.skill} onPick={setOpen} />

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

// ---------- Skill tree ----------

const SHORT: Record<SkillId, string> = {
  dsa: 'DSA',
  ts: 'TypeScript',
  design: 'System Design',
  react: 'React',
  node: 'Node.js',
  db: 'Databases',
  ai: 'AI & LLMs',
  devops: 'DevOps',
  testing: 'Testing',
  perf: 'Perf & Security',
};

// Where each node sits, in a 320 × 590 box. DSA is the root that runs every day; the rest unlock in the
// order the focus blocks teach them, branching out from TypeScript.
const POS: Record<SkillId, [number, number]> = {
  dsa: [160, 40],
  ts: [160, 140],
  design: [160, 240],
  react: [70, 340],
  node: [250, 340],
  db: [250, 440],
  ai: [160, 440],
  devops: [250, 540],
  testing: [70, 440],
  perf: [70, 540],
};
const EDGES: [SkillId, SkillId][] = [
  ['dsa', 'ts'],
  ['ts', 'design'],
  ['design', 'react'],
  ['design', 'node'],
  ['node', 'db'],
  ['react', 'ai'],
  ['node', 'ai'],
  ['db', 'devops'],
  ['react', 'testing'],
  ['testing', 'perf'],
];
const TREE_W = 320;
const TREE_H = 590;
const R = 24;

type NodeState = 'mastered' | 'active' | 'started' | 'locked';

function SkillTree({ progress, current, onPick }: { progress: ReturnType<typeof skillProgress>; current: SkillId; onPick: (id: SkillId) => void }) {
  const state = (id: SkillId): NodeState => {
    const p = progress[id];
    if (p.done >= p.total) return 'mastered';
    if (id === current || id === 'dsa') return 'active';
    return p.done > 0 ? 'started' : 'locked';
  };
  const color = (st: NodeState) => (st === 'mastered' ? colors.gold : st === 'locked' ? colors.border : colors.arcane);
  const unlocked = SKILLS.filter((sk) => state(sk.id) !== 'locked').length;
  return (
    <Panel title="Skill Tree" accent={colors.arcane} style={{ marginTop: space.xl }}>
      <Text style={styles.treeSub}>
        {unlocked} of {SKILLS.length} skills unlocked. Each focus block fills a node; when one is full, the next opens.
      </Text>
      <View style={{ width: '100%', maxWidth: TREE_W, aspectRatio: TREE_W / TREE_H, alignSelf: 'center', marginTop: space.md }}>
        <Svg width="100%" height="100%" viewBox={`0 0 ${TREE_W} ${TREE_H}`}>
          {EDGES.map(([a, b]) => {
            const lit = state(a) !== 'locked' && state(b) !== 'locked';
            // From under the label of the upper node to the edge of the lower node's ring.
            const x1 = POS[a][0];
            const y1 = POS[a][1] + R + 26;
            const dx = POS[b][0] - x1;
            const dy = POS[b][1] - y1;
            const len = Math.hypot(dx, dy) || 1;
            return (
              <Line
                key={a + b}
                x1={x1}
                y1={y1}
                x2={POS[b][0] - (dx / len) * (R + 7)}
                y2={POS[b][1] - (dy / len) * (R + 7)}
                stroke={lit ? colors.arcane : colors.border}
                strokeOpacity={lit ? 0.7 : 0.6}
                strokeWidth={lit ? 2 : 1.2}
                strokeDasharray={lit ? undefined : '4 5'}
              />
            );
          })}
          {SKILLS.map((sk) => {
            const [x, y] = POS[sk.id];
            const st = state(sk.id);
            const c = color(st);
            const p = progress[sk.id];
            const frac = Math.min(1, p.done / p.total);
            const circ = 2 * Math.PI * (R + 5);
            return (
              <Fragment key={sk.id}>
                {st === 'active' ? <Circle cx={x} cy={y} r={R + 11} fill={colors.arcane} fillOpacity={0.14} /> : null}
                <Circle cx={x} cy={y} r={R + 5} stroke={colors.border} strokeWidth={3} fill="none" />
                {frac > 0 ? (
                  <Circle
                    cx={x}
                    cy={y}
                    r={R + 5}
                    stroke={c}
                    strokeWidth={3}
                    fill="none"
                    strokeDasharray={`${circ * frac} ${circ}`}
                    strokeLinecap="round"
                    transform={`rotate(-90 ${x} ${y})`}
                  />
                ) : null}
                <Circle cx={x} cy={y} r={R} fill={colors.bg} />
                <Circle cx={x} cy={y} r={R} fill={st === 'mastered' ? `${colors.gold}33` : st === 'locked' ? colors.bg : `${colors.arcane}26`} stroke={c} strokeWidth={1.4} />
                {st === 'locked' ? (
                  <Path
                    d={`M${x - 6},${y - 1} h12 v9 h-12 Z M${x - 3.5},${y - 1} v-3 a3.5,3.5 0 0 1 7,0 v3`}
                    stroke={colors.muted}
                    strokeWidth={1.4}
                    fill="none"
                  />
                ) : (
                  <SvgText x={x} y={y + 5} fontSize={13} fontWeight="700" fontFamily="system-ui, -apple-system, Helvetica" fill={st === 'mastered' ? colors.gold : colors.text} textAnchor="middle">
                    {sk.id === 'dsa' ? p.done : `${p.done}/${p.total}`}
                  </SvgText>
                )}
                <SvgText x={x} y={y + R + 22} fontSize={12} fontWeight="600" fontFamily="system-ui, -apple-system, Helvetica" fill={st === 'locked' ? colors.muted : colors.textDim} textAnchor="middle">
                  {SHORT[sk.id]}
                </SvgText>
              </Fragment>
            );
          })}
        </Svg>
        {SKILLS.map((sk) => (
          <Pressable
            key={sk.id}
            onPress={() => onPick(sk.id)}
            accessibilityRole="button"
            accessibilityLabel={`${sk.name}: ${state(sk.id)}, ${progress[sk.id].done} of ${progress[sk.id].total}. Show topics`}
            style={{ position: 'absolute', left: `${((POS[sk.id][0] - 40) / TREE_W) * 100}%`, top: `${((POS[sk.id][1] - 32) / TREE_H) * 100}%`, width: `${(80 / TREE_W) * 100}%`, height: `${(80 / TREE_H) * 100}%` }}
          />
        ))}
      </View>
      <View style={styles.legend}>
        <Legend color={colors.gold} label="Mastered" />
        <Legend color={colors.arcane} label="Unlocked" />
        <Legend color={colors.border} label="Locked" />
      </View>
    </Panel>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { borderColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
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
  treeSub: { ...type.sub, color: colors.textDim },
  legend: { flexDirection: 'row', justifyContent: 'center', gap: space.lg, marginTop: space.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  legendText: { fontSize: 12, color: colors.muted },
  foot: { ...type.sub, color: colors.muted, marginTop: space.xl, textAlign: 'center' },
});
