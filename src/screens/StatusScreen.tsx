import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Bar, Group, Panel } from '../components/ui';
import { STATS, STAT_LABEL, Stat, bmi, nextRank, rankFor, statValue } from '../lib/game';
import { Reminders } from '../lib/reminders';
import { useStore } from '../lib/store';
import { colors, glow, space, type } from '../lib/theme';

const STAT_COLOR: Record<Stat, string> = {
  STR: colors.danger,
  AGI: colors.success,
  VIT: colors.primary,
  DIS: colors.violet,
};

const STAT_HINT: Record<Stat, string> = {
  STR: 'Lifting and training quests',
  AGI: 'Steps, walks and mobility',
  VIT: 'Sleep and hydration',
  DIS: 'Hitting food targets and penalties',
};

export function StatusScreen() {
  const s = useStore();
  if (!s.profile) return null;
  const rank = rankFor(s.level.level);
  const nr = nextRank(s.level.level);
  const maxStat = Math.max(...STATS.map((k) => statValue(s.statXp[k])), 20);
  const levelsToNext = nr ? nr.minLevel - s.level.level : 0;

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.title} accessibilityRole="header">
        Status
      </Text>

      {/* Hero: the rank seal */}
      <Panel accent={colors.gold} style={{ marginTop: space.lg }}>
        <View style={styles.hero}>
          <View style={styles.sealWrap} accessible accessibilityLabel={`Rank ${rank.rank}`}>
            <View style={[styles.sealOuter, glow(colors.gold, 0.55)]}>
              <View style={styles.sealInner}>
                <Text style={styles.sealLetter}>{rank.rank}</Text>
              </View>
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>Rank {rank.rank}</Text>
            <Text style={styles.rankTitle}>{rank.title}</Text>
            <Text style={styles.heroSub}>
              Level {s.level.level}, {s.profile.name || 'Hunter'}
            </Text>
          </View>
        </View>
        {nr ? (
          <View style={{ marginTop: space.lg }}>
            <Bar value={(s.level.level - rank.minLevel) / (nr.minLevel - rank.minLevel)} color={colors.gold} height={4} />
            <Text style={styles.nextRank}>
              {levelsToNext === 1 ? '1 level' : `${levelsToNext} levels`} to Rank {nr.rank}, {nr.title}
            </Text>
          </View>
        ) : (
          <Text style={styles.nextRank}>Highest rank reached.</Text>
        )}
      </Panel>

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
        <Row k="Class" v="V-Taper Builder" />
        <Row k="Goal" v="Lean bulk" />
        <Row k="Height" v={`${s.profile.heightCm} cm`} />
        <Row k="Weight" v={`${s.profile.weightKg} kg`} />
        <Row k="BMI" v={bmi(s.profile).toFixed(1)} />
      </Group>

      <Group inset={16} style={{ marginTop: space.xl }}>
        <Pressable
          onPress={() => router.push('/reminders')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceHi }]}
        >
          <Text style={[styles.rowV, { color: colors.primary }]}>Reminders</Text>
          <Text style={styles.rowK}>{remindersOn(s.reminders)} ›</Text>
        </Pressable>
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
  scroll: { paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: 140 },
  title: { ...type.display, color: colors.text },

  hero: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  sealWrap: { width: 92, height: 92, alignItems: 'center', justifyContent: 'center' },
  sealOuter: {
    width: 64,
    height: 64,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.gold,
    padding: 5,
    transform: [{ rotate: '45deg' }],
  },
  sealInner: {
    flex: 1,
    borderRadius: 9,
    backgroundColor: `${colors.gold}1A`,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: `${colors.gold}80`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sealLetter: { fontSize: 32, fontWeight: '800', color: colors.gold, transform: [{ rotate: '-45deg' }] },
  kicker: { ...type.section, fontWeight: '700', color: colors.gold },
  rankTitle: { ...type.display, fontSize: 30, color: colors.text, marginTop: 2 },
  heroSub: { ...type.sub, color: colors.textDim, marginTop: 2 },
  nextRank: { ...type.sub, color: colors.muted, marginTop: space.sm },

  statStrip: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  stat: {
    flex: 1,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderRadius: 16,
    backgroundColor: colors.slab,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
  },
  statValue: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: colors.text, ...type.num },
  statLabel: { ...type.sub, fontSize: 12, color: colors.muted, marginTop: 2 },

  section: { ...type.section, fontSize: 15, fontWeight: '700', color: colors.textDim, marginTop: space.xl, marginBottom: space.sm, paddingHorizontal: 4 },

  attr: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: 14, paddingHorizontal: space.lg },
  attrTag: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  attrCode: { fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  attrHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  attrName: { ...type.body, color: colors.text },
  attrVal: { fontSize: 20, fontWeight: '800', color: colors.text, ...type.num },
  attrHint: { ...type.sub, fontSize: 12, color: colors.muted },

  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 48, paddingHorizontal: space.lg },
  rowK: { ...type.body, fontWeight: '500', color: colors.textDim },
  rowV: { ...type.body, color: colors.text, ...type.num },
});
