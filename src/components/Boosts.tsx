// Emergency Quests, title unlocks, and the System's support on low days.
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { clock, emergencyFor, emergencyState } from '../lib/emergency';
import { HELP_LINE, Mood, dayLine, pickLine } from '../lib/encourage';
import { FEATS } from '../lib/feats';
import { Quest } from '../lib/quests';
import { sfx } from '../lib/sfx';
import { useStore } from '../lib/store';
import { askSystem } from '../lib/system';
import { colors, fonts, space, type } from '../lib/theme';
import { LottieMoment } from './LottieMoment';
import { Button, Flourish, Panel, PressScale } from './ui';

const minutesNow = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

/** Re-renders every 30 seconds, for countdowns. */
function useMinute() {
  const [m, setM] = useState(minutesNow);
  useEffect(() => {
    const id = setInterval(() => setM(minutesNow()), 30_000);
    return () => clearInterval(id);
  }, []);
  return m;
}

// ---------- Emergency Quest ----------

export function EmergencyQuest({ allQuests }: { allQuests: Quest[] }) {
  const s = useStore();
  const now = useMinute();
  const reduced = useReducedMotion();
  const e = s.ai.device ? emergencyFor(s.today, s.ai.device) : null;
  if (!e) return null;
  const state = emergencyState(e, now);
  const done = (s.done[s.today] ?? []).includes(e.quest.id);
  if (state === 'hidden' && !done) return null;

  if (done || state === 'expired') {
    return (
      <View style={styles.emSmall} accessibilityRole="text">
        <Text style={[styles.emSmallText, done && { color: colors.gold }]}>
          {done ? `Emergency Quest cleared: ${e.quest.title}, +${e.quest.xp} XP` : `Today's Emergency Quest (${e.quest.title}) has closed. No penalty.`}
        </Text>
      </View>
    );
  }

  const left = e.closes - now;
  const complete = () => {
    sfx.play('complete');
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    s.toggleQuest(e.quest, allQuests);
  };
  return (
    <Animated.View
      style={{
        marginTop: space.xl,
        animationName: reduced ? { from: { opacity: 0 }, to: { opacity: 1 } } : { from: { opacity: 0, transform: [{ scale: 0.96 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } },
        animationDuration: '400ms',
        animationTimingFunction: 'ease-out',
      }}
    >
      <Panel title="Emergency Quest" accent={colors.danger}>
        <Text style={styles.emKicker}>Double XP · closes at {clock(e.closes)}</Text>
        <Text style={styles.emTitle}>{e.quest.title}</Text>
        <Text style={styles.emDetail}>{e.quest.detail}</Text>
        <View style={styles.emRow}>
          <Text style={styles.emXp}>
            +{e.quest.xp} <Text style={styles.emStat}>{e.quest.stat}</Text>
          </Text>
          <Text style={styles.emLeft}>{left} min left</Text>
        </View>
        <Button title="Quest complete" tone={colors.danger} onPress={complete} />
        <Text style={styles.emFoot}>A bonus: skipping it costs nothing.</Text>
      </Panel>
    </Animated.View>
  );
}

// ---------- Title unlocked ----------

export function TitleUnlock() {
  const s = useStore();
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!s.titleUnlock) return;
    sfx.play('levelup');
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [s.titleUnlock]);
  if (!s.titleUnlock || s.levelUp != null || s.rankUp) return null;
  const feat = FEATS.find((f) => f.title === s.titleUnlock);
  const wear = () => {
    s.setTitle(s.titleUnlock);
    s.dismissTitleUnlock();
  };
  return (
    <Modal transparent animationType="fade" visible onRequestClose={s.dismissTitleUnlock}>
      <View style={styles.backdrop}>
        <Panel title="Title Unlocked" accent={colors.gold} style={{ width: '100%', maxWidth: 360 }}>
          <View style={styles.badgeBox}>{reduced ? null : <LottieMoment name="badge" fit="contain" style={styles.badgeFx} />}</View>
          <Text style={styles.bigTitle}>{s.titleUnlock}</Text>
          {feat ? <Text style={styles.sub}>{feat.desc}</Text> : null}
          <Flourish color={colors.gold} width={200} />
          <View style={{ gap: space.sm, marginTop: space.md }}>
            <Button title="Wear this title" tone={colors.gold} onPress={wear} />
            <Pressable onPress={s.dismissTitleUnlock} style={styles.later} accessibilityRole="button">
              <Text style={styles.laterText}>Not now</Text>
            </Pressable>
          </View>
        </Panel>
      </View>
    </Modal>
  );
}

// ---------- Feeling down ----------

function useMood(): Mood {
  const s = useStore();
  const feelDays = Object.keys(s.adaptive.feel).filter((k) => k < s.today).sort();
  const last = feelDays[feelDays.length - 1];
  return {
    missedYesterday: s.missedYesterday,
    streak: s.streak,
    level: s.level.level,
    hardLast: !!last && s.adaptive.feel[last] === 'hard',
    clearedDays: s.cleared.length,
  };
}

/** A steady line on a missed day or after a hard session. Nothing on normal days. */
export function SupportLine() {
  const s = useStore();
  const mood = useMood();
  if (!mood.missedYesterday && !mood.hardLast) return null;
  return <Text style={styles.support}>{dayLine(mood, s.today)}</Text>;
}

export function FeelingDown() {
  const s = useStore();
  const mood = useMood();
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(0);
  const [ai, setAi] = useState<{ headline: string; lines: string[] } | null>(null);
  const [asking, setAsking] = useState(false);

  const show = async () => {
    setOpen(true);
    setAi(null);
    if (!s.ai.on) return;
    setAsking(true);
    const got = await askSystem(s.ai, 'lift', {
      feeling: 'down',
      streak: s.streak,
      level: s.level.level,
      clearedDays: s.cleared.length,
      missedYesterday: mood.missedYesterday,
      lastSessionHard: mood.hardLast,
      questsDoneToday: (s.done[s.today] ?? []).length,
      titles: s.titles.slice(-3),
    });
    setAsking(false);
    if (got) setAi(got);
  };

  const another = () => {
    setAi(null);
    setN((x) => x + 1);
  };

  return (
    <>
      <PressScale onPress={show} accessibilityRole="button" style={styles.downBtn}>
        <Text style={styles.downText}>Feeling down? Tap for a word from the System</Text>
      </PressScale>
      <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <Panel title="The System" accent={colors.arcane} style={{ width: '100%', maxWidth: 380 }}>
            {asking ? (
              <ActivityIndicator color={colors.arcane} style={{ marginVertical: space.xl }} />
            ) : ai ? (
              <>
                <Text style={styles.liftHead}>{ai.headline}</Text>
                {ai.lines.map((l, i) => (
                  <Text key={i} style={styles.liftLine}>
                    {l}
                  </Text>
                ))}
              </>
            ) : (
              <Text style={styles.liftHead}>{pickLine(mood, n, s.today.length)}</Text>
            )}
            <Flourish color={colors.arcane} width={200} />
            <Text style={styles.help}>{HELP_LINE}</Text>
            <View style={{ gap: space.sm, marginTop: space.md }}>
              <Button title="I'll do one small quest" tone={colors.arcane} onPress={() => setOpen(false)} />
              <Pressable onPress={another} style={styles.later} accessibilityRole="button">
                <Text style={styles.laterText}>Another one</Text>
              </Pressable>
            </View>
          </Panel>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  emKicker: { fontFamily: fonts.displayRegular, fontSize: 13, letterSpacing: 1.2, color: colors.danger },
  emTitle: { ...type.title, color: colors.text, marginTop: space.xs },
  emDetail: { ...type.sub, color: colors.textDim, marginTop: 4 },
  emRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginVertical: space.md },
  emXp: { fontFamily: fonts.displayHeavy, fontSize: 24, color: colors.text },
  emStat: { fontSize: 13, fontWeight: '600', color: colors.muted },
  emLeft: { ...type.sub, color: colors.danger, fontWeight: '700' },
  emFoot: { ...type.sub, color: colors.muted, marginTop: space.sm, textAlign: 'center' },
  emSmall: { marginTop: space.lg, paddingHorizontal: 4 },
  emSmallText: { ...type.sub, color: colors.muted },

  backdrop: { flex: 1, backgroundColor: 'rgba(7,5,13,0.88)', alignItems: 'center', justifyContent: 'center', padding: space.xl },
  badgeBox: { height: 170, alignItems: 'center', justifyContent: 'center' },
  badgeFx: { width: 200, height: 200 },
  bigTitle: { fontFamily: fonts.displayHeavy, fontSize: 30, color: colors.gold, textAlign: 'center' },
  sub: { ...type.body, color: colors.textDim, textAlign: 'center', marginVertical: space.sm },
  later: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  laterText: { fontSize: 15, fontWeight: '600', color: colors.textDim },

  support: { ...type.sub, color: colors.arcane, marginTop: space.sm },
  downBtn: { minHeight: 44, justifyContent: 'center', marginTop: space.md, alignSelf: 'center', paddingHorizontal: space.md },
  downText: { fontSize: 14, fontWeight: '600', color: colors.arcane, textAlign: 'center' },
  liftHead: { fontFamily: fonts.display, fontSize: 20, lineHeight: 28, color: colors.text, textAlign: 'center', marginVertical: space.md },
  liftLine: { ...type.body, color: colors.textDim, textAlign: 'center', marginBottom: space.sm },
  help: { fontSize: 12, lineHeight: 17, color: colors.muted, textAlign: 'center', marginTop: space.sm },
});
