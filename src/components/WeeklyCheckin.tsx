import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Verdict, judge } from '../lib/checkin';
import { nutritionTargets, parseDay } from '../lib/game';
import { useStore } from '../lib/store';
import { askSystem } from '../lib/system';
import { verdictFacts } from '../lib/systemFacts';
import { colors, fonts, space, type } from '../lib/theme';
import { Button, Panel } from './ui';

const TONE_COLOR = {
  first: colors.primary,
  onPace: colors.success,
  slow: colors.gold,
  fast: colors.gold,
  losing: colors.danger,
} as const;

/** Once a week: "Report your weight." Then the System's verdict on your progress. */
export function WeeklyCheckin({ onClose, onSubmitted }: { onClose: () => void; onSubmitted: () => void }) {
  const s = useStore();
  const [input, setInput] = useState('');
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [judging, setJudging] = useState(false);
  const [by, setBy] = useState('');
  const last = s.weights[s.weights.length - 1];

  const submit = async () => {
    const kg = Math.round(parseFloat(input.replace(',', '.')) * 10) / 10;
    if (!kg || kg < 30 || kg > 250 || judging || !s.profile) return;
    const weights = [...s.weights.filter((w) => w.date !== s.today), { date: s.today, kg }].sort((a, b) => a.date.localeCompare(b.date));
    // Judge with the same data logWeight uses, so the stated calorie change matches what gets applied.
    const profile = { ...s.profile, weightKg: kg };
    const local = judge(weights, s.adaptive, s.today, Math.floor(parseDay(s.today).getTime() / 604_800_000), nutritionTargets(profile).pacePct);
    onSubmitted();
    s.logWeight(kg);

    // Claude rewords the judgement (never the numbers). If it's slow, off or fails, the System's own line stands.
    setJudging(true);
    const facts = verdictFacts(
      { profile, today: s.today, level: s.level.level, streak: s.streak, missedYesterday: s.missedYesterday, cleared: s.cleared, feel: s.adaptive.feel, weights, kcalAdjust: s.adaptive.kcalAdjust },
      local,
    );
    const ai = local.tone === 'first' ? null : await Promise.race([askSystem(s.ai, 'verdict', facts), new Promise<null>((r) => setTimeout(() => r(null), 9000))]);
    const v: Verdict = ai
      ? { ...local, headline: ai.headline, lines: local.lines.flatMap((l) => (l === local.body ? ai.lines : [l])), body: ai.lines.join(' ') }
      : local;
    setBy(ai ? ai.by : '');
    setJudging(false);

    s.saveVerdict({ date: s.today, tone: v.tone, headline: v.headline, lines: v.lines });
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(
        v.tone === 'onPace' || v.tone === 'first'
          ? Haptics.NotificationFeedbackType.Success
          : v.tone === 'losing'
            ? Haptics.NotificationFeedbackType.Error
            : Haptics.NotificationFeedbackType.Warning,
      );
    }
    setVerdict(v);
  };

  const later = () => {
    s.snoozeCheckin();
    onClose();
  };

  const accent = verdict ? TONE_COLOR[verdict.tone] : colors.primary;

  return (
    <Modal transparent animationType="fade" visible onRequestClose={verdict ? onClose : later}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <Panel title={verdict ? 'System Verdict' : 'Weekly Weigh-In'} accent={accent} style={styles.card}>

          {!verdict ? (
            <>
              <Text style={styles.title}>Report your weight.</Text>
              <Text style={styles.body}>
                Weigh yourself before food. The System uses this to judge your progress and set your calories.
                {last ? ` Last reading: ${last.kg.toFixed(1)} kg.` : ''}
              </Text>
              <View style={styles.inputRow}>
                <TextInput
                  value={input}
                  onChangeText={setInput}
                  placeholder="0.0"
                  placeholderTextColor={colors.muted}
                  keyboardType="decimal-pad"
                  returnKeyType="done"
                  onSubmitEditing={submit}
                  autoFocus
                  style={styles.input}
                  accessibilityLabel="Your weight in kilograms"
                />
                <Text style={styles.unit}>kg</Text>
              </View>
              <View style={{ marginTop: space.xl }}>
                <Button title={judging ? 'The System is judging…' : 'Submit'} onPress={submit} disabled={judging} />
              </View>
              <Pressable onPress={later} style={styles.secondary} accessibilityRole="button">
                <Text style={styles.secondaryText}>Ask me later</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.title}>{verdict.headline}</Text>
              {verdict.lines.map((l, i) => (
                <Text key={i} style={[styles.body, i === 0 && verdict.tone !== 'first' && styles.stat]}>
                  {l}
                </Text>
              ))}
              {by ? <Text style={styles.by}>Written by {by}</Text> : null}
              <View style={{ marginTop: space.xl }}>
                <Button title="Understood" onPress={onClose} tone={accent} />
              </View>
            </>
          )}
        </Panel>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2,3,8,0.9)', justifyContent: 'center', padding: space.xl },
  card: { maxWidth: 420, width: '100%', alignSelf: 'center' },
  title: { ...type.display, fontSize: 26, color: colors.text },
  body: { ...type.sub, fontSize: 15, lineHeight: 21, color: colors.textDim, marginTop: space.md },
  stat: { color: colors.text, fontWeight: '600', ...type.num },
  inputRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, marginTop: space.xl },
  input: { flex: 1, minWidth: 0, fontSize: 40, fontFamily: fonts.display, color: colors.text, borderBottomWidth: 1, borderBottomColor: colors.borderHi, paddingVertical: 4, ...type.num },
  unit: { fontSize: 20, fontWeight: '700', color: colors.muted },
  by: { ...type.sub, fontSize: 12, color: colors.muted, marginTop: space.md },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: space.sm },
  secondaryText: { fontSize: 15, fontWeight: '600', color: colors.textDim },
});
