import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Group } from '../components/ui';
import { Reminders, Time, applyReminders, ensurePermission, formatTime, shiftTime, supported } from '../lib/reminders';
import { useStore } from '../lib/store';
import { colors, fonts, space, type } from '../lib/theme';

type Key = keyof Reminders;
const MEAL_NAMES = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];

export default function RemindersRoute() {
  const insets = useSafeAreaInsets();
  const s = useStore();
  const r = s.reminders;
  const [denied, setDenied] = useState(false);
  const [status, setStatus] = useState('');
  const first = useRef(true);

  // Re-schedule shortly after any change, so tapping +/- quickly doesn't thrash the scheduler.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = setTimeout(() => {
      applyReminders(r)
        .then((n) => setStatus(n ? `${n} reminder${n === 1 ? '' : 's'} scheduled` : 'All reminders off'))
        .catch(() => setStatus('Couldn’t schedule reminders. Try again.'));
    }, 400);
    return () => clearTimeout(id);
  }, [r]);

  const toggle = async (key: Key, on: boolean) => {
    if (on) {
      const p = await ensurePermission();
      if (p !== 'granted') {
        setDenied(true);
        return;
      }
      setDenied(false);
    }
    s.setReminders({ ...r, [key]: { ...r[key], on } });
  };

  const setTime = (key: Exclude<Key, 'meals'>, time: Time) => s.setReminders({ ...r, [key]: { ...r[key], time } });
  const setMeal = (i: number, time: Time) =>
    s.setReminders({ ...r, meals: { ...r.meals, times: r.meals.times.map((t, j) => (j === i ? time : t)) } });

  return (
    <View style={[styles.root, { paddingTop: insets.top || space.md }]}>
      <View style={styles.bar}>
        <Text style={styles.title} accessibilityRole="header">
          Reminders
        </Text>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.done} accessibilityRole="button">
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}>
        {!supported ? (
          <Text style={styles.warn}>Reminders work on your iPhone. Open ARISE in Expo Go to set them.</Text>
        ) : null}
        {denied ? (
          <View style={styles.deniedBox}>
            <Text style={styles.warn}>Notifications are off for this app, so reminders can’t ring.</Text>
            <Pressable onPress={() => Linking.openSettings()} style={styles.settingsBtn} accessibilityRole="button">
              <Text style={styles.settingsText}>Open Settings</Text>
            </Pressable>
          </View>
        ) : null}

        <Section
          title="Workout"
          sub="On training days: Monday, Tuesday, Thursday and Friday"
          on={r.workout.on}
          onToggle={(v) => toggle('workout', v)}
        >
          <TimeRow label="Time" time={r.workout.time} onChange={(t) => setTime('workout', t)} />
        </Section>

        <Section title="Meals" sub="Four reminders to hit your protein and calories" on={r.meals.on} onToggle={(v) => toggle('meals', v)}>
          {r.meals.times.map((t, i) => (
            <TimeRow key={i} label={MEAL_NAMES[i]} time={t} onChange={(nt) => setMeal(i, nt)} />
          ))}
        </Section>

        <Section title="Sleep" sub="A wind-down nudge before bed" on={r.sleep.on} onToggle={(v) => toggle('sleep', v)}>
          <TimeRow label="Bedtime" time={r.sleep.time} onChange={(t) => setTime('sleep', t)} />
        </Section>

        <Section
          title="Weigh-in"
          sub="Daily weigh-ins let the System tune your calories"
          on={r.weighIn.on}
          onToggle={(v) => toggle('weighIn', v)}
        >
          <TimeRow label="Time" time={r.weighIn.time} onChange={(t) => setTime('weighIn', t)} />
        </Section>

        {status ? <Text style={styles.status}>{status}</Text> : null}
        <Text style={styles.foot}>
          Reminders follow your iPhone’s sound and Focus settings, so they stay quiet in silent mode.
        </Text>
      </ScrollView>
    </View>
  );
}

function Section({
  title,
  sub,
  on,
  onToggle,
  children,
}: {
  title: string;
  sub: string;
  on: boolean;
  onToggle: (v: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <View style={{ marginTop: space.xl }}>
      <Group inset={16}>
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>{title}</Text>
            <Text style={styles.rowSub}>{sub}</Text>
          </View>
          <Switch
            value={on}
            onValueChange={onToggle}
            disabled={!supported}
            trackColor={{ true: colors.primary, false: colors.surfaceHi }}
            thumbColor={on ? colors.text : colors.muted}
            accessibilityLabel={`${title} reminders`}
          />
        </View>
        {on ? children : null}
      </Group>
    </View>
  );
}

function TimeRow({ label, time, onChange }: { label: string; time: Time; onChange: (t: Time) => void }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { flex: 1 }]}>{label}</Text>
      <Step label="−" a11y={`${label} 15 minutes earlier`} onPress={() => onChange(shiftTime(time, -15))} />
      <Text style={styles.time} accessibilityLabel={`${label} at ${formatTime(time)}`}>
        {formatTime(time)}
      </Text>
      <Step label="+" a11y={`${label} 15 minutes later`} onPress={() => onChange(shiftTime(time, 15))} />
    </View>
  );
}

function Step({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [styles.step, pressed && { backgroundColor: colors.surfaceHi }]}
    >
      <Text style={styles.stepText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, paddingTop: space.sm },
  title: { ...type.display, fontSize: 30, color: colors.text, flex: 1 },
  done: { minHeight: 44, justifyContent: 'center' },
  doneText: { fontSize: 17, fontWeight: '600', color: colors.primary },
  scroll: { paddingHorizontal: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.lg, paddingVertical: 10 },
  rowTitle: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  rowSub: { ...type.sub, color: colors.muted, marginTop: 2 },
  rowLabel: { ...type.body, fontWeight: '500', color: colors.textDim },
  time: { ...type.body, ...type.num, color: colors.text, minWidth: 78, textAlign: 'center' },
  step: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 20, fontWeight: '600', color: colors.primary, marginTop: -2 },
  warn: { ...type.sub, color: colors.gold, marginTop: space.lg },
  deniedBox: { marginTop: space.sm },
  settingsBtn: { alignSelf: 'flex-start', marginTop: space.sm, minHeight: 44, justifyContent: 'center' },
  settingsText: { fontSize: 15, fontWeight: '600', color: colors.primary },
  status: { ...type.sub, color: colors.success, marginTop: space.xl, textAlign: 'center' },
  foot: { ...type.sub, color: colors.muted, marginTop: space.md, textAlign: 'center' },
});
