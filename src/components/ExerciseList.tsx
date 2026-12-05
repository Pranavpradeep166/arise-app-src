import { StyleSheet, Text, View } from 'react-native';
import { Quest } from '../lib/quests';
import { colors, fonts, space, type } from '../lib/theme';

/** Read-only list of a session's exercises: name, sets × reps, muscle focus and any coaching cue. */
export function ExerciseList({ items }: { items: Quest[] }) {
  return (
    <View style={{ marginTop: space.md }}>
      {items.map((q, i) => (
        <View key={q.id} style={[styles.ex, i > 0 && styles.rule]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{q.title}</Text>
            <Text style={styles.detail}>{q.detail}</Text>
            {q.cue ? <Text style={styles.cue}>{q.cue}</Text> : null}
          </View>
          {q.focus ? <Text style={styles.focus}>{q.focus}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  ex: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: 10 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  title: { ...type.body, color: colors.text },
  detail: { ...type.sub, color: colors.textDim, marginTop: 2 },
  cue: { ...type.sub, color: colors.gold, marginTop: 2 },
  focus: { fontFamily: fonts.displayRegular, fontSize: 12, letterSpacing: 0.8, color: colors.violet, marginTop: 3 },
});
