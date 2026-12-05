import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Verdict, judge } from '../lib/checkin';
import { nutritionTargets, parseDay } from '../lib/game';
import { useStore } from '../lib/store';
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
  const last = s.weights[s.weights.length - 1];

  const submit = () => {
    const kg = Math.round(parseFloat(input.replace(',', '.')) * 10) / 10;
    if (!kg || kg < 30 || kg > 250) return;
    const weights = [...s.weights.filter((w) => w.date !== s.today), { date: s.today, kg }].sort((a, b) => a.date.localeCompare(b.date));
    // Judge with the same data logWeight uses, so the stated calorie change matches what gets applied.
    const pace = s.profile ? nutritionTargets({ ...s.profile, weightKg: kg }).pacePct : undefined;
    const v = judge(weights, s.adaptive, s.today, Math.floor(parseDay(s.today).getTime() / 604_800_000), pace);
    onSubmitted();
    s.logWeight(kg);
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
                <Button title="Submit" onPress={submit} />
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
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: space.sm },
  secondaryText: { fontSize: 15, fontWeight: '600', color: colors.textDim },
});
