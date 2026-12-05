// The wake-up scene: a full-screen "System awakening" with a rune burst, today's quests, the briefing and music.
// Rare and earned once a day, so this is where the motion budget goes. Music needs a tap on iPhone, hence "Rise".
import { useEffect, useRef, useState } from 'react';
import { AppState, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { inWakeWindow, markShown, onOpenAwaken, shownToday, takeAwakenLink } from '../lib/awaken';
import { Player, playAwaken } from '../lib/awakenAudio';
import { required } from '../lib/quests';
import { useStore, useTodayPlan } from '../lib/store';
import { colors, fonts, space } from '../lib/theme';
import { RuneRing } from './art';
import { Flourish } from './ui';

const SIZE = 300;
const MAX_MUSIC_MS = 5 * 60_000;
const C = SIZE / 2;
const RAYS = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2;
  const r0 = 96;
  const r1 = i % 3 === 0 ? 148 : i % 2 ? 118 : 132;
  return `M${C + Math.cos(a) * r0},${C + Math.sin(a) * r0} L${C + Math.cos(a) * r1},${C + Math.sin(a) * r1}`;
}).join(' ');

export function AwakenScene() {
  const s = useStore();
  const plan = useTodayPlan();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const player = useRef<Player | null>(null);

  // Decide whether to show it: a wake-up link, the Preview button, or the first open after the wake-up time.
  useEffect(() => {
    if (!s.ready) return;
    const check = async (fromLink: boolean) => {
      if (fromLink || (s.profile && s.reminders.wake.on && inWakeWindow(s.reminders.wake.time, new Date()) && !(await shownToday(s.today)))) {
        setOpen(true);
        markShown(s.today);
      }
    };
    check(takeAwakenLink());
    const sub = AppState.addEventListener('change', (st) => st === 'active' && check(takeAwakenLink()));
    const off = onOpenAwaken(() => setOpen(true));
    return () => {
      sub.remove();
      off();
    };
  }, [s.ready, s.today, s.profile, s.reminders.wake.on, s.reminders.wake.time.hour, s.reminders.wake.time.minute]);

  const stop = () => {
    player.current?.stop();
    player.current = null;
    setPlaying(false);
  };

  const rise = async () => {
    const p = await playAwaken();
    if (p) {
      player.current = p;
      setPlaying(true);
      setBlocked(false);
    } else setBlocked(true);
  };

  // Try to start the music by itself; iPhone usually wants a tap first, which "Rise" gives it.
  // It stops when the scene closes, when you leave the app, and after 5 minutes at most.
  useEffect(() => {
    if (!open || Platform.OS !== 'web') return;
    rise();
    const hide = () => document.visibilityState === 'hidden' && stop();
    document.addEventListener('visibilitychange', hide);
    const cap = setTimeout(stop, MAX_MUSIC_MS);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      clearTimeout(cap);
      stop();
    };
  }, [open]);

  const close = () => {
    stop();
    setOpen(false);
  };

  if (!open) return null;
  const quests = plan ? required(plan.quests).slice(0, 5) : [];
  const brief = s.briefing && s.briefing.date === s.today ? s.briefing : null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
      <View style={[styles.root, { paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.lg }]}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <Text style={styles.system}>[ SYSTEM ]</Text>

          <View style={styles.burst}>
            <Animated.View
              style={{
                position: 'absolute',
                animationName: reduced
                  ? { from: { opacity: 0.5 }, to: { opacity: 0.5 } }
                  : { from: { opacity: 0, transform: [{ scale: 0.5 }] }, '45%': { opacity: 1 }, to: { opacity: 0.55, transform: [{ scale: 1.06 }] } },
                animationDuration: '1400ms',
                animationFillMode: 'forwards',
                animationTimingFunction: 'ease-out',
              }}
            >
              <Svg width={SIZE} height={SIZE}>
                <Path d={RAYS} stroke={colors.glow} strokeWidth={2} strokeLinecap="round" />
                <Circle cx={C} cy={C} r={142} stroke={colors.primary} strokeOpacity={0.35} strokeDasharray="2 10" fill="none" />
              </Svg>
            </Animated.View>
            <RuneRing size={180} color={colors.primary} />
            <Animated.Text
              style={[
                styles.eye,
                reduced
                  ? null
                  : {
                      animationName: { from: { opacity: 0.55 }, to: { opacity: 1 } },
                      animationDuration: '2400ms',
                      animationIterationCount: 'infinite',
                      animationDirection: 'alternate',
                      animationTimingFunction: 'ease-in-out',
                    },
              ]}
            >
              ARISE
            </Animated.Text>
          </View>

          <Text style={styles.headline}>{brief?.headline || 'You have awakened, Hunter.'}</Text>
          {(brief?.lines.length ? brief.lines : ['A new day of quests is ready. Clear them before the day ends.']).map((l, i) => (
            <Text key={i} style={styles.line}>
              {l}
            </Text>
          ))}

          <Flourish color={colors.primary} width={220} />

          {plan ? (
            <View style={styles.quests}>
              <Text style={styles.label}>Today · {plan.dayName}</Text>
              {quests.map((q) => (
                <Text key={q.id} style={styles.quest}>
                  ◆ {q.title}
                </Text>
              ))}
            </View>
          ) : (
            <Text style={styles.line}>Open ARISE from your Home Screen to see today’s quests.</Text>
          )}
          {brief?.tip ? <Text style={styles.tip}>{brief.tip}</Text> : null}
        </ScrollView>

        <View style={styles.actions}>
          {Platform.OS === 'web' && !playing ? (
            <Pressable onPress={rise} style={styles.rise} accessibilityRole="button" accessibilityLabel="Rise. Starts the music">
              <Text style={styles.riseText}>Rise</Text>
            </Pressable>
          ) : null}
          {blocked && !playing ? <Text style={styles.hint}>Tap Rise to start the music.</Text> : null}
          {playing ? (
            <Pressable onPress={stop} style={styles.stop} accessibilityRole="button">
              <Text style={styles.stopText}>Stop music</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={close} style={[styles.enter, !playing && Platform.OS === 'web' && styles.enterQuiet]} accessibilityRole="button">
            <Text style={[styles.enterText, !playing && Platform.OS === 'web' && { color: colors.textDim }]}>Begin today’s quests</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space.xl },
  scroll: { alignItems: 'center', paddingBottom: space.xl, maxWidth: 440, width: '100%', alignSelf: 'center' },
  system: { fontFamily: fonts.mono, fontSize: 13, letterSpacing: 4, color: colors.primary, marginTop: space.sm },
  burst: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center', marginVertical: space.sm },
  eye: { position: 'absolute', fontFamily: fonts.displayHeavy, fontSize: 30, letterSpacing: 6, color: colors.glow },
  headline: { fontFamily: fonts.display, fontSize: 26, lineHeight: 34, color: colors.text, textAlign: 'center', marginBottom: space.sm },
  line: { fontSize: 16, lineHeight: 23, color: colors.textDim, textAlign: 'center', marginBottom: space.xs },
  quests: { alignSelf: 'stretch', marginTop: space.md, gap: space.sm },
  label: { fontFamily: fonts.display, fontSize: 15, color: colors.gold, marginBottom: space.xs },
  quest: { fontSize: 16, lineHeight: 22, color: colors.text },
  tip: { fontSize: 15, lineHeight: 22, color: colors.arcane, marginTop: space.lg, alignSelf: 'stretch' },
  actions: { gap: space.sm, maxWidth: 440, width: '100%', alignSelf: 'center' },
  rise: { minHeight: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  riseText: { fontFamily: fonts.displayHeavy, fontSize: 20, letterSpacing: 4, color: colors.bg },
  hint: { fontSize: 13, color: colors.muted, textAlign: 'center' },
  stop: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  stopText: { fontSize: 15, fontWeight: '600', color: colors.textDim },
  enter: { minHeight: 52, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  enterQuiet: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border },
  enterText: { fontSize: 16, fontWeight: '700', color: colors.bg },
});
