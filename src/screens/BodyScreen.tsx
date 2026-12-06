import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { BodyMap, useMuscles, weakSpots } from '../components/MuscleMap';
import { Button, Label, Mono, Panel, PressScale } from '../components/ui';
import { weeklyTrend } from '../lib/adaptive';
import { formatPace, nutritionTargets, parseDay } from '../lib/game';
import { useStore } from '../lib/store';
import { colors, fonts, radius, space, type } from '../lib/theme';

export function BodyScreen({ onEditProfile, onReminders }: { onEditProfile: () => void; onReminders: () => void }) {
  const s = useStore();
  const muscles = useMuscles();
  const [input, setInput] = useState('');
  if (!s.profile) return null;

  const t = nutritionTargets(s.profile, s.adaptive.kcalAdjust);
  const trend = weeklyTrend(s.weights, s.today);
  const start = s.weights[0]?.kg ?? s.profile.weightKg;
  const current = s.weights[s.weights.length - 1]?.kg ?? s.profile.weightKg;
  const delta = current - start;
  const recent = [...s.weights].reverse().slice(0, 8);
  const min = Math.min(...s.weights.map((w) => w.kg), current) - 1;
  const max = Math.max(...s.weights.map((w) => w.kg), current) + 1;

  const save = () => {
    const kg = parseFloat(input.replace(',', '.'));
    if (!kg || kg < 30 || kg > 250) return;
    s.logWeight(Math.round(kg * 10) / 10);
    setInput('');
  };

  const confirmReset = () => {
    const doReset = () => s.reset();
    if (Platform.OS === 'web') {
      if (window.confirm('Erase all progress? This cannot be undone.')) doReset();
    } else {
      Alert.alert('Erase all progress?', 'This cannot be undone.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Erase', style: 'destructive', onPress: doReset },
      ]);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <Text style={styles.kicker}>Growth log</Text>
      <Text style={styles.title} accessibilityRole="header">
        Body
      </Text>

      <MuscleCard scores={muscles} />

      <Panel title="Weight" style={{ marginTop: space.xl }}>
        <View style={styles.bigRow}>
          <View>
            <Mono style={styles.big}>{current.toFixed(1)}</Mono>
            <Label>kg now</Label>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Mono style={[styles.delta, { color: delta >= 0 ? colors.success : colors.danger }]}>
              {delta >= 0 ? '+' : ''}
              {delta.toFixed(1)} kg
            </Mono>
            <Label>since start</Label>
          </View>
        </View>

        {s.weights.length > 1 ? (
          <View style={styles.chart}>
            {s.weights.slice(-14).map((w) => (
              <View key={w.date} style={styles.barCol}>
                <View style={[styles.chartBar, { height: `${((w.kg - min) / (max - min)) * 100}%` }]} />
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.inputRow}>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Today's weight (kg)"
            placeholderTextColor={colors.muted}
            keyboardType="decimal-pad"
            style={styles.input}
            onSubmitEditing={save}
            returnKeyType="done"
          />
          <Pressable onPress={save} style={styles.logBtn} accessibilityRole="button" accessibilityLabel="Log weight">
            <Text style={styles.logText}>Log</Text>
          </Pressable>
        </View>
        <Text style={styles.note}>Weigh in the morning, after the toilet, before food. Target pace: {formatPace(t.paceKg)} per week.</Text>

        {recent.length ? (
          <View style={{ marginTop: space.md }}>
            {recent.map((w) => (
              <View key={w.date} style={styles.logRow}>
                <Label>{parseDay(w.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</Label>
                <Mono style={{ fontSize: 13 }}>{w.kg.toFixed(1)} kg</Mono>
              </View>
            ))}
          </View>
        ) : null}
      </Panel>

      {s.lastVerdict ? (
        <Panel title="Last Verdict" accent={colors.gold} style={{ marginTop: space.lg }}>
          <Text style={styles.verdictHead}>{s.lastVerdict.headline}</Text>
          {s.lastVerdict.lines.map((l, i) => (
            <Text key={i} style={styles.note}>
              {l}
            </Text>
          ))}
        </Panel>
      ) : null}

      <Panel title="Daily Fuel" style={{ marginTop: space.lg }}>
        <View style={styles.grid}>
          <Tile label="Calories" value={t.calories.toLocaleString()} unit="kcal" color={colors.gold} />
          <Tile label="Protein" value={String(t.proteinG)} unit="g" color={colors.danger} />
          <Tile label="Water" value={String(t.waterL)} unit="L" color={colors.primary} />
          <Tile label="Maintenance" value={t.maintenance.toLocaleString()} unit="kcal" color={colors.muted} />
        </View>
        <Text style={styles.note}>
          {trend == null
            ? 'Log your weight a few times over 10+ days and the System will tune your calories to your real trend.'
            : `Your trend: ${trend >= 0 ? '+' : ''}${trend.toFixed(2)} kg per week (target ${formatPace(t.paceKg)}).`}
          {s.adaptive.kcalAdjust
            ? ` Calories adjusted ${s.adaptive.kcalAdjust > 0 ? '+' : ''}${s.adaptive.kcalAdjust} kcal from your trend.`
            : ' The System checks every 2 weeks and moves calories by 150 kcal if you drift off pace.'}
        </Text>
      </Panel>

      <View style={{ marginTop: space.xl, gap: space.md }}>
        <Button title="REMINDERS" onPress={onReminders} tone={colors.primary} />
        <Button title="EDIT PROFILE" onPress={onEditProfile} tone={colors.textDim} />
        <Button title="RESET PROGRESS" onPress={confirmReset} tone={colors.danger} />
      </View>
    </ScrollView>
  );
}

function Tile({ label, value, unit, color }: { label: string; value: string; unit: string; color: string }) {
  return (
    <View style={styles.tile}>
      <Label>{label}</Label>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 4 }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 22, color }}>{value}</Text>
        <Label style={{ fontSize: 11 }}>{unit}</Label>
      </View>
    </View>
  );
}

/** The body map at a glance, opening the full Muscle Map. */
function MuscleCard({ scores }: { scores: ReturnType<typeof useMuscles> }) {
  const top = [...scores].sort((a, b) => b.points - a.points)[0];
  const weak = weakSpots(scores)[0];
  return (
    <PressScale
      onPress={() => router.push('/muscles')}
      accessibilityRole="button"
      accessibilityLabel="Open Muscle Map"
      style={{ marginTop: space.lg }}
    >
      <Panel title="Muscle Map">
        <BodyMap scores={scores} />
        <Text style={styles.note}>
          {!top || top.points === 0
            ? 'Complete a workout and each muscle starts earning points.'
            : `Strongest: ${top.name}, Lv ${top.level}.${weak ? ` Bring up: ${weak.name}.` : ''}`}
        </Text>
        <Text style={styles.mapLink}>Open Muscle Map ›</Text>
      </Panel>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  mapLink: { fontFamily: fonts.display, fontSize: 13, letterSpacing: 1, color: colors.primary, marginTop: space.sm, minHeight: 24 },
  verdictHead: { fontFamily: fonts.display, color: colors.text, fontSize: 18 },
  kicker: { ...type.section, color: colors.muted },
  logText: { fontFamily: fonts.display, color: colors.primary, fontSize: 15, letterSpacing: 1.5, textTransform: 'uppercase' },
  scroll: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: 140 },
  title: { ...type.display, color: colors.text, marginTop: 2 },
  bigRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  big: { fontFamily: fonts.displayHeavy, fontSize: 44 },
  delta: { fontSize: 18, fontWeight: '800' },
  chart: { flexDirection: 'row', height: 70, gap: 4, marginTop: space.lg, alignItems: 'flex-end' },
  barCol: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  chartBar: {
    backgroundColor: `${colors.primary}66`,
    borderTopWidth: 2,
    borderTopColor: colors.glow,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    minHeight: 4,
  },
  inputRow: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  input: {
    flex: 1,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: space.md,
    fontSize: 16,
  },
  logBtn: {
    height: 48,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: `${colors.primary}1A`,
    justifyContent: 'center',
    minWidth: 64,
    alignItems: 'center',
  },
  note: { color: colors.textDim, fontSize: 13, lineHeight: 19, marginTop: space.md },
  logRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: {
    width: '48.5%',
    flexGrow: 1,
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
