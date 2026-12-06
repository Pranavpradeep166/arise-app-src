import { router } from 'expo-router';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Emblem } from '../components/art';
import { Bar, Chip, Group, Panel, PressScale } from '../components/ui';
import { featProgress, jobClass } from '../lib/feats';
import { FOCUS_INFO, GOAL_INFO, STATS, STAT_LABEL, Stat, bmi, classFor, rankInfo, statValue } from '../lib/game';
import { RANK_ORDER, TRIALS } from '../lib/progress';
import { nextRankLine } from '../components/Motivation';
import { Reminders } from '../lib/reminders';
import { featFactsOf, useStore } from '../lib/store';
import { AI_MODEL_LABEL, AiModel } from '../lib/system';
import { colors, fonts, space, type } from '../lib/theme';

const STAT_COLOR: Record<Stat, string> = {
  STR: colors.danger,
  AGI: colors.success,
  VIT: colors.azure,
  DIS: colors.violet,
  INT: colors.arcane,
};

const STAT_HINT: Record<Stat, string> = {
  STR: 'Lifting and training quests',
  AGI: 'Steps, walks and mobility',
  VIT: 'Sleep and hydration',
  DIS: 'Hitting food targets and penalties',
  INT: 'DSA, focus blocks and milestone builds',
};

export function StatusScreen() {
  const s = useStore();
  if (!s.profile) return null;
  // Your rank is earned through trials; your level only opens the next one.
  const rank = rankInfo(s.rank.earned);
  const job = jobClass(s.statXp, s.level.level);
  const feats = featProgress(featFactsOf(s, s.today));
  const nextCode = RANK_ORDER[RANK_ORDER.indexOf(rank.rank) + 1];
  const nr = nextCode ? rankInfo(nextCode) : undefined;
  const trialLine = nextRankLine(s);
  const maxStat = Math.max(...STATS.map((k) => statValue(s.statXp[k])), 20);
  const levelsToNext = nr ? Math.max(0, nr.minLevel - s.level.level) : 0;

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.title} accessibilityRole="header">
        Status
      </Text>

      {/* Hero: the rank seal */}
      <Panel title="Rank" accent={colors.gold} style={{ marginTop: space.lg }}>
        <View style={styles.hero}>
          <Emblem size={104} rank={rank.rank} color={colors.gold} />
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>Rank {rank.rank}</Text>
            <Text style={styles.rankTitle}>{rank.title}</Text>
            <Text style={styles.heroSub}>
              Level {s.level.level}, {s.profile.name || 'Hunter'}
            </Text>
            {s.title ? <Text style={styles.heroTitle}>{s.title}</Text> : null}
          </View>
        </View>
        {nr ? (
          <View style={{ marginTop: space.lg }}>
            <Bar value={Math.min(1, (s.level.level - rank.minLevel) / (nr.minLevel - rank.minLevel))} color={colors.gold} height={4} />
            <Text style={styles.nextRank}>
              {trialLine ??
                `${levelsToNext === 1 ? '1 level' : `${levelsToNext} levels`} to the ${TRIALS[nr.rank as keyof typeof TRIALS].name.toLowerCase()} for Rank ${nr.rank}, ${nr.title}`}
            </Text>
          </View>
        ) : (
          <Text style={styles.nextRank}>Highest rank reached.</Text>
        )}
      </Panel>

      <Panel title="Job Class" accent={colors.arcane} style={{ marginTop: space.xl }}>
        <Text style={styles.jobName}>{job.name}</Text>
        {job.stats.length ? <Text style={styles.jobStats}>{job.stats.map((k) => STAT_LABEL[k]).join(' + ')}</Text> : null}
        <Text style={styles.jobAbout}>{job.about}</Text>
      </Panel>

      {s.titles.length ? (
        <>
          <Text style={styles.section} accessibilityRole="header">
            Title
          </Text>
          <View style={styles.titleChips} accessibilityRole="radiogroup">
            <Chip label="None" active={!s.title} onPress={() => s.setTitle(null)} />
            {s.titles.map((t) => (
              <Chip key={t} label={t} active={s.title === t} onPress={() => s.setTitle(t)} />
            ))}
          </View>
        </>
      ) : null}

      <Text style={styles.section} accessibilityRole="header">
        Feats
      </Text>
      <Group inset={16}>
        {feats.map((f) => (
          <View key={f.title} style={styles.feat} accessible accessibilityLabel={`${f.title}. ${f.desc}. ${f.earned ? 'Earned' : `${f.n} of ${f.goal}`}`}>
            <View style={styles.attrHead}>
              <Text style={[styles.attrName, { color: f.earned ? colors.gold : colors.text }]}>{f.title}</Text>
              <Text style={styles.attrVal}>{f.earned ? 'Earned' : `${f.n} / ${f.goal}`}</Text>
            </View>
            <Text style={styles.attrHint}>{f.desc}. Unlocks the title.</Text>
            {f.earned ? null : <Bar value={f.n / f.goal} color={colors.gold} height={3} />}
          </View>
        ))}
      </Group>

      <View style={styles.statStrip}>
        <Stat2 value={s.xp.toLocaleString()} label="Total XP" />
        <Stat2 value={String(s.streak)} label="Day streak" />
        <Stat2 value={String(s.cleared.length)} label="Days cleared" />
      </View>

      <Text style={styles.section} accessibilityRole="header">
        Attributes
      </Text>
      <Group>
        {STATS.map((k) => {
          const v = statValue(s.statXp[k]);
          return (
            <View key={k} style={styles.attr} accessible accessibilityLabel={`${STAT_LABEL[k]}, ${v}. ${STAT_HINT[k]}`}>
              <View style={[styles.attrTag, { backgroundColor: `${STAT_COLOR[k]}1F` }]}>
                <Text style={[styles.attrCode, { color: STAT_COLOR[k] }]}>{k}</Text>
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <View style={styles.attrHead}>
                  <Text style={styles.attrName}>{STAT_LABEL[k]}</Text>
                  <Text style={styles.attrVal}>{v}</Text>
                </View>
                <Bar value={v / (maxStat * 1.15)} color={STAT_COLOR[k]} height={4} />
                <Text style={styles.attrHint}>{STAT_HINT[k]}</Text>
              </View>
            </View>
          );
        })}
      </Group>

      <Text style={styles.section} accessibilityRole="header">
        Profile
      </Text>
      <Group inset={16}>
        <Row k="Build" v={classFor(s.profile)} />
        <Row k="Goal" v={GOAL_INFO[s.profile.goal].label} />
        <Row k="Focus" v={FOCUS_INFO[s.profile.focus].label} />
        <Row k="Training" v={`${s.profile.days} days · ${s.profile.equipment === 'gym' ? 'Gym' : 'Home'}`} />
        <Row k="Height" v={`${s.profile.heightCm} cm`} />
        <Row k="Weight" v={`${s.profile.weightKg} kg`} />
        <Row k="BMI" v={bmi(s.profile).toFixed(1)} />
      </Group>

      <Text style={styles.section} accessibilityRole="header">
        System Voice
      </Text>
      <Group inset={16}>
        <View style={styles.row}>
          <View style={{ flex: 1, paddingVertical: 10 }}>
            <Text style={styles.rowV}>Claude writes the System</Text>
            <Text style={styles.voiceSub}>Daily briefing and weekly verdict, from your game data. No name is sent.</Text>
          </View>
          <Switch
            value={s.ai.on}
            onValueChange={(on) => s.setAi({ ...s.ai, on })}
            trackColor={{ true: colors.arcane, false: colors.surfaceHi }}
            thumbColor={s.ai.on ? colors.text : colors.muted}
            accessibilityLabel="Claude writes the System's messages"
          />
        </View>
        {s.ai.on ? (
          <View style={[styles.row, { gap: space.sm, justifyContent: 'flex-start', paddingVertical: 10 }]}>
            {(['haiku', 'sonnet'] as AiModel[]).map((m) => (
              <Chip key={m} label={AI_MODEL_LABEL[m]} active={s.ai.model === m} onPress={() => s.setAi({ ...s.ai, model: m })} />
            ))}
          </View>
        ) : null}
        {s.ai.on ? (
          <Text style={[styles.voiceSub, { paddingHorizontal: space.lg, paddingBottom: space.md }]}>
            {s.ai.model === 'haiku' ? 'Haiku: fast, about $0.01–0.03 a month.' : 'Sonnet: richer writing, about $0.30–0.60 a month.'} Without a
            connection, the System uses its own lines.
          </Text>
        ) : null}
      </Group>

      <Group inset={16} style={{ marginTop: space.xl }}>
        <PressScale onPress={() => router.push('/skills')} accessibilityRole="button" style={styles.row}>
          <Text style={[styles.rowV, { color: colors.arcane }]}>Skill Path</Text>
          <Text style={styles.rowK}>Developer INT ›</Text>
        </PressScale>
        <PressScale onPress={() => router.push('/backup')} accessibilityRole="button" style={styles.row}>
          <Text style={[styles.rowV, { color: colors.primary }]}>Backup</Text>
          <Text style={styles.rowK}>Export or restore ›</Text>
        </PressScale>
        <PressScale onPress={() => router.push('/reminders')} accessibilityRole="button" style={styles.row}>
          <Text style={[styles.rowV, { color: colors.primary }]}>Reminders</Text>
          <Text style={styles.rowK}>{remindersOn(s.reminders)} ›</Text>
        </PressScale>
      </Group>
    </ScrollView>
  );
}

function remindersOn(r: Reminders) {
  const n = [r.workout, r.meals, r.sleep, r.weighIn].filter((x) => x.on).length;
  return n ? `${n} on` : 'Off';
}

function Stat2({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowK}>{k}</Text>
      <Text style={styles.rowV}>{v}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  heroTitle: { fontFamily: fonts.displayRegular, fontSize: 13, letterSpacing: 1, color: colors.gold, marginTop: 4 },
  titleChips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  scroll: { paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: 140 },
  title: { ...type.display, color: colors.text },

  hero: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  kicker: { fontFamily: fonts.displayRegular, fontSize: 13, letterSpacing: 1, color: colors.gold },
  rankTitle: { ...type.display, fontSize: 28, color: colors.text, marginTop: 2 },
  heroSub: { ...type.sub, color: colors.textDim, marginTop: 2 },
  nextRank: { ...type.sub, color: colors.muted, marginTop: space.sm },

  statStrip: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  stat: {
    flex: 1,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderRadius: 10,
    backgroundColor: colors.slab,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statValue: { fontFamily: fonts.display, fontSize: 24, color: colors.text, ...type.num },
  statLabel: { ...type.sub, fontSize: 12, color: colors.muted, marginTop: 2 },

  section: { fontFamily: fonts.display, fontSize: 16, letterSpacing: 1, color: colors.textDim, marginTop: space.xl, marginBottom: space.sm, paddingHorizontal: 4 },

  attr: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: 14, paddingHorizontal: space.lg },
  attrTag: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  attrCode: { fontFamily: fonts.display, fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  attrHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  attrName: { ...type.body, color: colors.text },
  attrVal: { fontFamily: fonts.display, fontSize: 20, color: colors.text, ...type.num },
  attrHint: { ...type.sub, fontSize: 12, color: colors.muted },
  feat: { paddingVertical: 12, paddingHorizontal: space.md, gap: 4 },
  jobName: { fontFamily: fonts.displayHeavy, fontSize: 26, color: colors.text },
  jobStats: { fontSize: 12, fontWeight: '700', color: colors.arcane, marginTop: 2 },
  jobAbout: { ...type.sub, color: colors.textDim, marginTop: space.sm },

  voiceSub: { ...type.sub, fontSize: 13, color: colors.muted, marginTop: 2 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 48, paddingHorizontal: space.lg },
  rowK: { ...type.body, fontWeight: '500', color: colors.textDim },
  rowV: { ...type.body, color: colors.text, ...type.num },
});
