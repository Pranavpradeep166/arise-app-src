import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BodyMap, FOCUS, useMuscles, weakSpots } from '../components/MuscleMap';
import { Label, Panel } from '../components/ui';
import { MuscleScore, WEEKLY_SETS } from '../lib/muscles';
import { colors, fonts, space, type } from '../lib/theme';

/** Each muscle's level from the workouts you've completed, and where this week is short. */
export default function MusclesRoute() {
  const insets = useSafeAreaInsets();
  const scores = useMuscles();
  const weak = weakSpots(scores);
  const total = scores.reduce((n, m) => n + m.points, 0);
  const sorted = [...scores].sort((a, b) => b.points - a.points);

  return (
    <View style={[styles.root, { paddingTop: insets.top || space.md }]}>
      <View style={styles.bar}>
        <Text style={styles.title} accessibilityRole="header">
          Muscle Map
        </Text>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.done} accessibilityRole="button">
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}>
        <Text style={styles.intro}>
          Every set you finish scores the muscles it trains, so each one levels up on its own. Aim for {WEEKLY_SETS.low} to {WEEKLY_SETS.high} hard
          sets a week per muscle.
        </Text>

        <Panel title="Body" style={{ marginTop: space.xl }}>
          <BodyMap scores={scores} />
        </Panel>

        {total > 0 && weak.length ? (
          <Panel title="Bring these up" accent={colors.danger} style={{ marginTop: space.xl }}>
            {weak.slice(0, 3).map((m) => (
              <View key={m.key} style={styles.weakRow}>
                <Text style={styles.weakName}>
                  {m.name}
                  {FOCUS.includes(m.key) ? <Text style={styles.focusTag}> Your focus</Text> : null}
                </Text>
                <Text style={styles.weakSets}>
                  {Math.round(m.weekSets)} of {WEEKLY_SETS.low} sets
                </Text>
              </View>
            ))}
            <Text style={styles.note}>Under {WEEKLY_SETS.low} sets this week. Don't skip these exercises, and log every set.</Text>
          </Panel>
        ) : null}

        <Panel title="Levels" style={{ marginTop: space.xl }}>
          {total === 0 ? <Text style={styles.note}>Complete a workout and your muscles start scoring here.</Text> : null}
          {sorted.map((m) => (
            <MuscleRow key={m.key} m={m} />
          ))}
          <Text style={[styles.note, { marginTop: space.md }]}>
            10 points a set. Logged sets count as you did them, otherwise the planned sets. A push-up habit day or an Emergency Quest counts as 2
            sets. The first named muscle in an exercise gets full points, the second gets 60%.
          </Text>
        </Panel>
      </ScrollView>
    </View>
  );
}

function MuscleRow({ m }: { m: MuscleScore }) {
  const sets = Math.round(m.weekSets);
  const band =
    sets >= WEEKLY_SETS.low && sets <= WEEKLY_SETS.high
      ? { text: 'On target', color: colors.success }
      : sets > WEEKLY_SETS.high
        ? { text: 'Above range', color: colors.azure }
        : { text: 'Low', color: FOCUS.includes(m.key) ? colors.danger : colors.gold };
  const tone = m.level >= 10 ? colors.gold : colors.primary;
  return (
    <View style={styles.row} accessible accessibilityLabel={`${m.name}, level ${m.level}, ${m.points} points, ${sets} sets this week, ${band.text}`}>
      <View style={styles.rowTop}>
        <Text style={styles.name}>{m.name}</Text>
        <Text style={[styles.lv, { color: m.points ? tone : colors.muted }]}>Lv {m.level}</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${(m.into / m.need) * 100}%`, backgroundColor: tone }]} />
      </View>
      <View style={styles.rowTop}>
        <Text style={styles.small}>
          {m.points} pts · {m.into}/{m.need} to Lv {m.level + 1}
        </Text>
        <Label style={{ color: band.color }}>{`${sets} sets · ${band.text}`}</Label>
      </View>
    </View>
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
  note: { ...type.sub, color: colors.muted, lineHeight: 19 },
  weakRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingVertical: space.sm },
  weakName: { fontFamily: fonts.display, fontSize: 16, color: colors.text, flexShrink: 1 },
  focusTag: { fontFamily: undefined, fontSize: 12, fontWeight: '600', color: colors.danger },
  weakSets: { ...type.sub, ...type.num, color: colors.danger, fontWeight: '700' },
  row: { paddingVertical: space.sm, gap: 6 },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm },
  name: { fontFamily: fonts.display, fontSize: 16, color: colors.text },
  lv: { fontFamily: fonts.displayHeavy, fontSize: 16, ...type.num },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  small: { ...type.sub, fontSize: 12, color: colors.muted, ...type.num },
});
