import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Verdict, judge } from '../lib/checkin';
import { parseDay } from '../lib/game';
import { useStore } from '../lib/store';
import { colors, glow, space, type } from '../lib/theme';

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
    const v = judge(weights, s.adaptive, s.today, Math.floor(parseDay(s.today).getTime() / 604_800_000));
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
        <View style={[styles.card, { borderColor: `${accent}AA` }, glow(accent, 0.6)]}>
          <Text style={[styles.kicker, { color: accent }]}>{verdict ? 'System verdict' : 'Weekly weigh-in'}</Text>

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
              <Pressable onPress={submit} style={[styles.primary, { backgroundColor: colors.primary }]} accessibilityRole="button">
                <Text style={styles.primaryText}>Submit</Text>
              </Pressable>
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
              <Pressable onPress={onClose} style={[styles.primary, { backgroundColor: accent }]} accessibilityRole="button">
                <Text style={styles.primaryText}>Understood</Text>
              </Pressable>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2,3,8,0.9)', justifyContent: 'center', padding: space.xl },
  card: { borderRadius: 18, borderWidth: 1, backgroundColor: colors.bgRaised, padding: space.xl, maxWidth: 420, width: '100%', alignSelf: 'center' },
  kicker: { ...type.section, fontWeight: '700' },
  title: { ...type.display, fontSize: 28, color: colors.text, marginTop: space.sm },
  body: { ...type.sub, fontSize: 15, lineHeight: 21, color: colors.textDim, marginTop: space.md },
  stat: { color: colors.text, fontWeight: '600', ...type.num },
  inputRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm, marginTop: space.xl },
  input: { flex: 1, minWidth: 0, fontSize: 40, fontWeight: '800', color: colors.text, borderBottomWidth: 1, borderBottomColor: colors.borderHi, paddingVertical: 4, ...type.num },
  unit: { fontSize: 20, fontWeight: '700', color: colors.muted },
  primary: { marginTop: space.xl, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontSize: 17, fontWeight: '700', color: colors.bg },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: space.xs },
  secondaryText: { fontSize: 15, fontWeight: '600', color: colors.muted },
});
