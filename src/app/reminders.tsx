import { router } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import { createElement, useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Group } from '../components/ui';
import { Reminders, Time, applyReminders, ensurePermission, formatTime, scheduleTrial, supported } from '../lib/reminders';
import { openAwaken } from '../lib/awaken';
import { clearCustomTrack, customTrack, saveCustomTrack } from '../lib/awakenAudio';
import { scheduleOf } from '../lib/quests';
import { useStore } from '../lib/store';
import { PushState, disablePush, enablePush, pushState, syncPush, testPush, testScheduledPush } from '../lib/webpush';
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
  const web = Platform.OS === 'web';
  const [push, setPush] = useState<PushState | null>(web ? null : 'unsupported');
  const [busy, setBusy] = useState(false);
  const [trialNote, setTrialNote] = useState('');
  const canSet = supported || push === 'on';
  const weekdays = scheduleOf(s.profile).weekdays;
  const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const trainingSub =
    weekdays.length === 6 ? 'Monday to Saturday' : weekdays.length === 5 ? 'Monday to Friday' : weekdays.map((d) => DAY[d]).join(', ');

  useEffect(() => {
    if (web) pushState().then(setPush).catch(() => setPush('unsupported'));
  }, [web]);

  // Re-schedule shortly after any change, so tapping +/- quickly doesn't thrash the scheduler.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const id = setTimeout(() => {
      (web ? syncPush(r, weekdays) : applyReminders(r, weekdays))
        .then((n) => {
          if (n == null) return;
          setStatus(n ? `${n} reminder${n === 1 ? '' : 's'} scheduled` : 'All reminders off');
        })
        .catch(() => setStatus(web ? 'Couldn’t reach the reminder server. Check your connection.' : 'Couldn’t schedule reminders. Try again.'));
    }, web ? 800 : 400);
    return () => clearTimeout(id);
  }, [r]);

  const toggle = async (key: Key, on: boolean) => {
    if (on && !web) {
      const p = await ensurePermission();
      if (p !== 'granted') {
        setDenied(true);
        return;
      }
      setDenied(false);
    }
    s.setReminders({ ...r, [key]: { ...r[key], on } });
  };

  const runPush = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setStatus('');
    try {
      await fn();
      setStatus(ok);
    } catch {
      setStatus('Couldn’t reach the reminder server. Check your connection and try again.');
    }
    setBusy(false);
    setPush(await pushState().catch(() => push));
  };

  // Schedules a one-off wake-up call 2 minutes out, through the same path as real reminders.
  const runTrial = async (fn: () => Promise<string | undefined>) => {
    setBusy(true);
    setTrialNote('');
    try {
      const at = await fn();
      if (at) {
        const [h, m] = at.split(':').map(Number);
        setTrialNote(`Test wake-up call set for ${formatTime({ hour: h, minute: m })}. Lock your phone and wait.`);
      }
    } catch {
      setTrialNote(web ? 'Couldn’t reach the reminder server. Check your connection and try again.' : 'Couldn’t schedule the test. Try again.');
    }
    setBusy(false);
  };
  const nativeTrial = async () => {
    if ((await ensurePermission()) !== 'granted') {
      setDenied(true);
      return undefined;
    }
    const at = new Date(Date.now() + 120_000);
    await scheduleTrial(2);
    return `${at.getHours()}:${at.getMinutes()}`;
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
        {web && push ? (
          <PushPanel
            state={push}
            busy={busy}
            onEnable={() => runPush(() => enablePush(r, weekdays).then((st) => st !== 'on' && Promise.reject()), 'Notifications are on.')}
            onTest={() => runPush(testPush, 'Test sent. It should arrive in a few seconds.')}
            onTrial={() => runTrial(() => testScheduledPush(r, weekdays))}
            onDisable={() => runPush(disablePush, 'Notifications are off.')}
          />
        ) : null}
        {supported ? (
          <Pressable onPress={() => runTrial(nativeTrial)} disabled={busy} style={styles.settingsBtn} accessibilityRole="button">
            <Text style={styles.settingsText}>Test in 2 minutes</Text>
          </Pressable>
        ) : null}
        {trialNote ? <Text style={[styles.status, { marginTop: space.sm }]}>{trialNote}</Text> : null}
        {denied ? (
          <View style={styles.deniedBox}>
            <Text style={styles.warn}>Notifications are off for this app, so reminders can’t ring.</Text>
            <Pressable onPress={() => Linking.openSettings()} style={styles.settingsBtn} accessibilityRole="button">
              <Text style={styles.settingsText}>Open Settings</Text>
            </Pressable>
          </View>
        ) : null}

        <Section
          title="Wake-up call"
          sub="Every day, Sunday included"
          on={r.wake.on}
          enabled={canSet}
          onToggle={(v) => toggle('wake', v)}
        >
          <TimeRow label="Time" time={r.wake.time} onChange={(t) => setTime('wake', t)} />
          <AlarmRow time={r.wake.time} />
          <WakeSceneRow />
        </Section>

        <Section
          title="Workout"
          sub={`On training days: ${trainingSub}`}
          on={r.workout.on} enabled={canSet}
          onToggle={(v) => toggle('workout', v)}
        >
          <TimeRow label="Time" time={r.workout.time} onChange={(t) => setTime('workout', t)} />
        </Section>

        <Section title="Meals" sub="Four reminders to hit your protein and calories" on={r.meals.on} enabled={canSet} onToggle={(v) => toggle('meals', v)}>
          {r.meals.times.map((t, i) => (
            <TimeRow key={i} label={MEAL_NAMES[i]} time={t} onChange={(nt) => setMeal(i, nt)} />
          ))}
        </Section>

        <Section title="Sleep" sub="A wind-down nudge before bed" on={r.sleep.on} enabled={canSet} onToggle={(v) => toggle('sleep', v)}>
          <TimeRow label="Bedtime" time={r.sleep.time} onChange={(t) => setTime('sleep', t)} />
        </Section>

        <Section
          title="Weigh-in"
          sub="Daily weigh-ins let the System tune your calories"
          on={r.weighIn.on} enabled={canSet}
          onToggle={(v) => toggle('weighIn', v)}
        >
          <TimeRow label="Time" time={r.weighIn.time} onChange={(t) => setTime('weighIn', t)} />
        </Section>

        {status ? <Text style={styles.status}>{status}</Text> : null}
        <Text style={styles.foot}>
          Reminders follow your iPhone’s sound and Focus settings, so they stay quiet in silent mode. For a wake-up that
          always rings, use Set iPhone alarm under Wake-up call.
        </Text>
      </ScrollView>
    </View>
  );
}

function Section({
  title,
  sub,
  on,
  enabled,
  onToggle,
  children,
}: {
  title: string;
  sub: string;
  on: boolean;
  enabled: boolean;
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
            disabled={!enabled}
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

const PUSH_TEXT: Record<PushState, string> = {
  'needs-home-screen': 'To get reminders on your iPhone, open ARISE from its Home Screen icon. In Safari, tap Share, then Add to Home Screen.',
  unsupported: 'This browser can’t receive reminders. On iPhone, add ARISE to your Home Screen (iOS 16.4 or later).',
  'no-server': 'Reminders aren’t set up for this copy of ARISE yet.',
  denied: 'Notifications are blocked for ARISE. Turn them on in Settings › Notifications › ARISE, then come back.',
  off: 'Turn on notifications so the System can reach you, even when ARISE is closed.',
  on: 'Notifications are on. Your reminders below are sent to this phone.',
};

function PushPanel({
  state,
  busy,
  onEnable,
  onTest,
  onTrial,
  onDisable,
}: {
  state: PushState;
  busy: boolean;
  onEnable: () => void;
  onTest: () => void;
  onTrial: () => void;
  onDisable: () => void;
}) {
  return (
    <View style={styles.pushBox}>
      <Text style={[styles.pushText, state === 'on' && { color: colors.text }]}>{PUSH_TEXT[state]}</Text>
      {state === 'off' ? (
        <Pressable onPress={onEnable} disabled={busy} style={styles.pushBtn} accessibilityRole="button">
          <Text style={styles.pushBtnText}>{busy ? 'Turning on…' : 'Turn on notifications'}</Text>
        </Pressable>
      ) : null}
      {state === 'on' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl }}>
          <Pressable onPress={onTest} disabled={busy} style={styles.settingsBtn} accessibilityRole="button">
            <Text style={styles.settingsText}>Send a test</Text>
          </Pressable>
          <Pressable onPress={onTrial} disabled={busy} style={styles.settingsBtn} accessibilityRole="button">
            <Text style={styles.settingsText}>Test in 2 minutes</Text>
          </Pressable>
          <Pressable onPress={onDisable} disabled={busy} style={styles.settingsBtn} accessibilityRole="button">
            <Text style={[styles.settingsText, { color: colors.muted }]}>Turn off</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** A time you can set to any minute: the phone's own time wheel on the web app, the native picker in the app. */
function TimeRow({ label, time, onChange }: { label: string; time: Time; onChange: (t: Time) => void }) {
  const [open, setOpen] = useState(false); // Android shows its picker as a dialog
  const value = `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`;
  const date = new Date(2000, 0, 1, time.hour, time.minute);
  const fromDate = (d?: Date) => d && onChange({ hour: d.getHours(), minute: d.getMinutes() });
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { flex: 1 }]}>{label}</Text>
      {Platform.OS === 'web' ? (
        createElement('input', {
          type: 'time',
          value,
          'aria-label': label === 'Time' ? 'Reminder time' : `${label} time`,
          onChange: (e: { target: { value: string } }) => {
            const m = /^(\d{2}):(\d{2})/.exec(e.target.value);
            if (m) onChange({ hour: +m[1], minute: +m[2] });
          },
          style: WEB_TIME,
        })
      ) : Platform.OS === 'ios' ? (
        <DateTimePicker
          value={date}
          mode="time"
          display="compact"
          themeVariant="dark"
          accentColor={colors.primary}
          onChange={(_, d) => fromDate(d)}
          accessibilityLabel={`${label} time`}
        />
      ) : (
        <>
          <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${label} at ${formatTime(time)}. Change`} style={styles.timeBtn}>
            <Text style={styles.time}>{formatTime(time)}</Text>
          </Pressable>
          {open ? (
            <DateTimePicker
              value={date}
              mode="time"
              onChange={(ev, d) => {
                setOpen(false);
                if (ev.type === 'set') fromDate(d);
              }}
            />
          ) : null}
        </>
      )}
    </View>
  );
}

// A web app can only send a notification (one sound, quiet in silent mode). A ringing alarm needs the Clock
// app, so this hands the time to a one-time "ARISE Alarm" shortcut that sets the iPhone's own alarm.
const ALARM_SHORTCUT = 'ARISE Alarm';
const alarmUrl = (t: Time) =>
  `shortcuts://run-shortcut?name=${encodeURIComponent(ALARM_SHORTCUT)}&input=text&text=${encodeURIComponent(
    `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`,
  )}`;

const SCENE_URL = 'https://arise-app.arise-push.workers.dev/?awaken=1';

/** Preview the wake-up scene and choose its music: the ARISE theme or your own song from Files. */
function WakeSceneRow() {
  const [track, setTrack] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    customTrack().then((t) => setTrack(t?.name ?? null));
  }, []);
  const pick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'audio/*';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      if (f.size > 25 * 1024 * 1024) return setMsg('That file is over 25 MB. Choose a shorter song.');
      try {
        await saveCustomTrack(f);
        setTrack(f.name);
        setMsg('');
      } catch {
        setMsg('Couldn’t save that song. Try another file.');
      }
    };
    input.click();
  };
  return (
    <View style={[styles.row, { flexDirection: 'column', alignItems: 'stretch', gap: space.xs }]}>
      <Text style={styles.rowLabel}>Wake-up scene</Text>
      <Text style={styles.rowSub}>
        Opens when you tap the wake-up notification or first open ARISE after your wake-up time. Music: {track ?? 'ARISE theme'}.
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl }}>
        <Pressable onPress={openAwaken} style={styles.settingsBtn} accessibilityRole="button">
          <Text style={styles.settingsText}>Preview</Text>
        </Pressable>
        {Platform.OS === 'web' ? (
          <Pressable onPress={pick} style={styles.settingsBtn} accessibilityRole="button">
            <Text style={styles.settingsText}>{track ? 'Change song' : 'Use my own song'}</Text>
          </Pressable>
        ) : null}
        {track ? (
          <Pressable
            onPress={() => clearCustomTrack().then(() => setTrack(null)).catch(() => {})}
            style={styles.settingsBtn}
            accessibilityRole="button"
          >
            <Text style={[styles.settingsText, { color: colors.muted }]}>Use ARISE theme</Text>
          </Pressable>
        ) : null}
      </View>
      {msg ? <Text style={styles.warn}>{msg}</Text> : null}
    </View>
  );
}

function AlarmRow({ time }: { time: Time }) {
  const [help, setHelp] = useState(false);
  const [err, setErr] = useState('');
  return (
    <View style={[styles.row, { flexDirection: 'column', alignItems: 'stretch', gap: space.sm }]}>
      <Pressable
        onPress={() => Linking.openURL(alarmUrl(time)).catch(() => setErr('Couldn’t open Shortcuts. It’s free in the App Store.'))}
        style={styles.alarmBtn}
        accessibilityRole="button"
        accessibilityLabel={`Set iPhone alarm for ${formatTime(time)}`}
      >
        <Text style={styles.alarmBtnText}>Set iPhone alarm for {formatTime(time)}</Text>
      </Pressable>
      <Text style={styles.rowSub}>
        A real alarm that rings in silent mode, set in your Clock app. Tap again after you change the time.
      </Text>
      {err ? <Text style={styles.warn}>{err}</Text> : null}
      <Pressable onPress={() => setHelp(!help)} style={styles.settingsBtn} accessibilityRole="button">
        <Text style={styles.settingsText}>{help ? 'Hide setup' : 'First time? Set up the shortcut'}</Text>
      </Pressable>
      {help ? (
        <Text style={styles.help}>
          {`One time only, in the Shortcuts app:
1. Tap +, and name the shortcut exactly ${ALARM_SHORTCUT}.
2. Add Find Alarms. Tap the filter and set Label contains ARISE.
3. Add Delete Alarm, so the old ARISE alarm goes away.
4. Add Create Alarm. Set Time to Shortcut Input, Label to ARISE: Wake up, Hunter, and Repeat to every day.
5. In Settings › Apps › Shortcuts › Advanced, turn on Allow Deleting Without Confirmation.
Then come back and tap Set iPhone alarm. Shortcuts opens, sets the alarm, and you can switch back.

To start the wake-up scene when you stop the alarm:
6. In Shortcuts, open Automation, tap +, choose Alarm, then Is Stopped, and pick the ARISE alarm. Choose Run Immediately.
7. Add Open URLs with ${SCENE_URL}
That opens the scene in Safari with the ARISE theme. For your quests and your own song, tap the Wake up, Hunter notification instead, or open ARISE from your Home Screen.`}
        </Text>
      ) : null}
    </View>
  );
}

const WEB_TIME = {
  appearance: 'none',
  WebkitAppearance: 'none',
  colorScheme: 'dark',
  background: 'transparent',
  color: colors.text,
  border: `1px solid ${colors.border}`,
  borderRadius: 10,
  fontSize: 17,
  fontVariantNumeric: 'tabular-nums',
  minHeight: 44,
  minWidth: 110,
  padding: '0 12px',
  textAlign: 'center',
} as const;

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
  alarmBtn: { minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, paddingHorizontal: space.lg },
  alarmBtnText: { fontSize: 16, fontWeight: '700', color: colors.bg },
  help: { ...type.sub, fontSize: 14, lineHeight: 21, color: colors.textDim },
  timeBtn: { minHeight: 44, minWidth: 110, borderRadius: 10, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  warn: { ...type.sub, color: colors.gold, marginTop: space.lg },
  deniedBox: { marginTop: space.sm },
  settingsBtn: { alignSelf: 'flex-start', marginTop: space.sm, minHeight: 44, justifyContent: 'center' },
  settingsText: { fontSize: 15, fontWeight: '600', color: colors.primary },
  pushBox: { marginTop: space.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: 'rgba(18,13,31,0.85)' },
  pushText: { ...type.sub, fontSize: 15, lineHeight: 21, color: colors.textDim },
  pushBtn: { marginTop: space.md, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  pushBtnText: { fontSize: 16, fontWeight: '700', color: colors.bg },
  status: { ...type.sub, color: colors.success, marginTop: space.xl, textAlign: 'center' },
  foot: { ...type.sub, color: colors.muted, marginTop: space.md, textAlign: 'center' },
});
