import { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { askSystem } from '../lib/system';
import { briefingFacts } from '../lib/systemFacts';
import { useStore, useTodayPlan, useWeekPlan } from '../lib/store';
import { colors, space, type } from '../lib/theme';
import { Label, Panel } from './ui';

/** Today's briefing from the System: written by Claude once a day, or the app's own line when that isn't possible. */
export function SystemBriefing() {
  const s = useStore();
  const plan = useTodayPlan();
  const week = useWeekPlan();
  const asked = useRef<string | null>(null);
  const saved = s.briefing?.date === s.today ? s.briefing : null;

  useEffect(() => {
    if (!s.ready || !s.profile || !plan || !week || saved || !s.ai.on || asked.current === s.today) return;
    asked.current = s.today;
    const facts = briefingFacts(
      {
        profile: s.profile,
        today: s.today,
        level: s.level.level,
        streak: s.streak,
        missedYesterday: s.missedYesterday,
        cleared: s.cleared,
        feel: s.adaptive.feel,
        weights: s.weights,
        kcalAdjust: s.adaptive.kcalAdjust,
      },
      plan,
      week.next,
    );
    askSystem(s.ai, 'briefing', facts).then((r) => r && s.saveBriefing({ ...r, date: s.today }));
    // Only the day, the switch and readiness decide whether to ask; the rest is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.ready, s.today, s.ai.on, !!plan, !!week, !!saved]);

  if (!plan) return null;
  const local = {
    headline: plan.isTraining ? `${plan.dayName}. Begin.` : 'Rest day. Recover.',
    lines: [plan.note || (s.streak ? `Streak: ${s.streak} day${s.streak === 1 ? '' : 's'}. Do not break it.` : 'Clear every quest to start a streak.')],
    tip: '',
    by: '',
  };
  const b = saved && s.ai.on ? saved : local;

  return (
    <Panel title="System Briefing" accent={colors.arcane} style={{ marginTop: space.xl }}>
      <Text style={styles.head}>{b.headline}</Text>
      {b.lines.map((l, i) => (
        <Text key={i} style={styles.line}>
          {l}
        </Text>
      ))}
      {b.tip ? (
        <View style={styles.tip}>
          <Label style={{ color: colors.arcane }}>Today</Label>
          <Text style={styles.tipText}>{b.tip}</Text>
        </View>
      ) : null}
      {b.by ? <Text style={styles.by}>Written by {b.by}</Text> : null}
    </Panel>
  );
}

const styles = StyleSheet.create({
  head: { ...type.title, color: colors.text },
  line: { ...type.sub, fontSize: 15, lineHeight: 21, color: colors.textDim, marginTop: space.sm },
  tip: { marginTop: space.md, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  tipText: { ...type.sub, fontSize: 15, lineHeight: 21, color: colors.text, marginTop: 4 },
  by: { ...type.sub, fontSize: 12, color: colors.muted, marginTop: space.md },
});
