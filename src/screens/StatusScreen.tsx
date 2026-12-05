import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Bar, Label, Mono, Panel } from '../components/ui';
import { STATS, STAT_LABEL, Stat, bmi, nextRank, rankFor, statValue } from '../lib/game';
import { useStore } from '../lib/store';
import { colors, glow, space } from '../lib/theme';

const STAT_COLOR: Record<Stat, string> = {
  STR: colors.danger,
  AGI: colors.success,
  VIT: colors.primary,
  DIS: colors.violet,
};

const STAT_HINT: Record<Stat, string> = {
  STR: 'Lifting & training quests',
  AGI: 'Steps, walks, mobility',
  VIT: 'Sleep & hydration',
  DIS: 'Hitting food targets, penalties',
};

export function StatusScreen() {
  const s = useStore();
  if (!s.profile) return null;
  const rank = rankFor(s.level.level);
  const nr = nextRank(s.level.level);
  const maxStat = Math.max(...STATS.map((k) => statValue(s.statXp[k])), 20);

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Label>[ Status Window ]</Label>
      <Text style={styles.title}>STATUS</Text>

      <Panel title="PLAYER" style={{ marginTop: space.lg }}>
        <Row k="Name" v={s.profile.name || 'Hunter'} />
        <Row k="Level" v={String(s.level.level)} accent />
        <Row k="Rank" v={`${rank.rank} · ${rank.title}`} accent />
        <Row k="Class" v="V-Taper Builder" />
        <Row k="Total XP" v={s.xp.toLocaleString()} />
        <Row k="Streak" v={`${s.streak} days`} />
        <Row k="Quests cleared" v={String(s.cleared.length)} />
        {nr ? (
          <View style={{ marginTop: space.md }}>
            <Label>
              Next rank {nr.rank} at LV.{nr.minLevel}
            </Label>
            <View style={{ marginTop: 6 }}>
              <Bar value={(s.level.level - rank.minLevel) / (nr.minLevel - rank.minLevel)} color={colors.gold} />
            </View>
          </View>
        ) : null}
      </Panel>

      <Panel title="ATTRIBUTES" style={{ marginTop: space.lg }}>
        <View style={{ gap: space.lg }}>
          {STATS.map((k) => {
            const v = statValue(s.statXp[k]);
            return (
              <View key={k}>
                <View style={styles.statHead}>
                  <View style={[styles.statTag, { borderColor: STAT_COLOR[k] }, glow(STAT_COLOR[k], 0.4)]}>
                    <Mono style={{ color: STAT_COLOR[k], fontWeight: '800', fontSize: 12 }}>{k}</Mono>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.statName}>{STAT_LABEL[k]}</Text>
                    <Text style={styles.statHint}>{STAT_HINT[k]}</Text>
                  </View>
                  <Mono style={styles.statVal}>{v}</Mono>
                </View>
                <View style={{ marginTop: 8 }}>
                  <Bar value={v / (maxStat * 1.15)} color={STAT_COLOR[k]} height={6} />
                </View>
              </View>
            );
          })}
        </View>
      </Panel>

      <Panel title="BODY" accent={colors.violet} style={{ marginTop: space.lg }}>
        <Row k="Height" v={`${s.profile.heightCm} cm`} />
        <Row k="Weight" v={`${s.profile.weightKg} kg`} />
        <Row k="BMI" v={bmi(s.profile).toFixed(1)} />
        <Row k="Goal" v="Lean bulk · V-taper" />
      </Panel>
    </ScrollView>
  );
}

function Row({ k, v, accent }: { k: string; v: string; accent?: boolean }) {
  return (
    <View style={styles.row}>
      <Label>{k}</Label>
      <Mono style={accent ? [styles.rowV, { color: colors.primary }] : styles.rowV}>{v}</Mono>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: space.lg, paddingBottom: 140 },
  title: { color: colors.text, fontSize: 30, fontWeight: '800', letterSpacing: 6, marginTop: 4 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowV: { fontSize: 14, fontWeight: '700' },
  statHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  statTag: { width: 44, height: 30, borderRadius: 6, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  statName: { color: colors.text, fontWeight: '700', fontSize: 15 },
  statHint: { color: colors.muted, fontSize: 12 },
  statVal: { fontSize: 24, fontWeight: '800' },
});
