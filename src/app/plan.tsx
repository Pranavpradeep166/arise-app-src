import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExerciseList } from '../components/ExerciseList';
import { Label, Panel } from '../components/ui';
import { parseDay } from '../lib/game';
import { SPLIT_INFO } from '../lib/program';
import { WeekDay, useStore, useWeekPlan } from '../lib/store';
import { colors, fonts, space, type } from '../lib/theme';

const STATUS: Record<WeekDay['status'], { label: string; color: string }> = {
  today: { label: 'Today', color: colors.gold },
  done: { label: 'Done', color: colors.success },
  missed: { label: 'Missed', color: colors.danger },
  upcoming: { label: 'Upcoming', color: colors.textDim },
  off: { label: '', color: colors.muted },
};

const weekday = (k: string) => parseDay(k).toLocaleDateString(undefined, { weekday: 'long' });
const shortDate = (k: string) => parseDay(k).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** The whole week at a glance: every session's exercises, sets and reps, with today marked. */
export default function PlanRoute() {
  const insets = useSafeAreaInsets();
  const week = useWeekPlan();
  const days = useStore().profile?.days ?? 6;

  return (
    <View style={[styles.root, { paddingTop: insets.top || space.md }]}>
      <View style={styles.bar}>
        <Text style={styles.title} accessibilityRole="header">
          Weekly Plan
        </Text>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.done} accessibilityRole="button">
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}>
        <Text style={styles.intro}>
          {SPLIT_INFO[days].about} The other days are rest. The workouts run in order, so if you miss a day, the next
          training day gives you the session you missed.
        </Text>

        {week?.days.map((d) => (d.plan.isTraining ? <TrainingDay key={d.key} day={d} /> : <OffDay key={d.key} day={d} />))}
      </ScrollView>
    </View>
  );
}

function TrainingDay({ day }: { day: WeekDay }) {
  const st = STATUS[day.status];
  const accent = day.status === 'today' ? colors.gold : day.status === 'missed' ? colors.danger : colors.primary;
  const exercises = day.plan.quests.filter((q) => q.kind === 'training');
  return (
    <Panel title={weekday(day.key)} accent={accent} style={{ marginTop: space.xl, opacity: day.status === 'done' ? 0.75 : 1 }}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.dayName}>{day.plan.dayName}</Text>
          <Text style={styles.sub}>{day.plan.subtitle}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Label style={{ color: st.color }}>{st.label}</Label>
          <Text style={styles.date}>{shortDate(day.key)}</Text>
        </View>
      </View>
      {day.plan.note && day.status !== 'done' ? <Text style={styles.note}>{day.plan.note}</Text> : null}
      <ExerciseList items={exercises} />
    </Panel>
  );
}

function OffDay({ day }: { day: WeekDay }) {
  const today = day.status === 'today';
  return (
    <View style={[styles.off, today && { borderColor: colors.gold }]}>
      <View style={{ flex: 1 }}>
        <Label style={{ color: today ? colors.gold : colors.muted }}>{today ? `${weekday(day.key)} · Today` : weekday(day.key)}</Label>
        <Text style={styles.offName}>{day.plan.dayName}</Text>
        <Text style={styles.sub}>{day.plan.subtitle}</Text>
      </View>
      <Text style={styles.date}>{shortDate(day.key)}</Text>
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
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  dayName: { ...type.title, color: colors.text },
  sub: { ...type.sub, color: colors.muted, marginTop: 2 },
  date: { ...type.sub, ...type.num, color: colors.muted, marginTop: 2 },
  note: { ...type.sub, color: colors.gold, marginTop: space.sm },
  off: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: space.lg,
    padding: space.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(18,13,31,0.7)',
  },
  offName: { fontFamily: fonts.display, fontSize: 17, color: colors.text, marginTop: 2 },
});
