// The body map: an original front and back figure drawn in code. Each muscle glows brighter as its level
// rises, and the muscles the plan wants to bring up (glutes, back) get a red outline while they're under
// target for the week.
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { emergencyFor } from '../lib/emergency';
import { PUSHUPS } from '../lib/habits';
import { Muscle, MuscleScore, WEEKLY_SETS, muscleScores } from '../lib/muscles';
import { useStore } from '../lib/store';
import { colors, space, type } from '../lib/theme';

/** The muscles your goals call for: lower body and the V-taper. */
export const FOCUS: Muscle[] = ['glutes', 'back'];

/** Every muscle's points and level from your completed workouts, push-up habit days and Emergency Quests. */
export function useMuscles(): MuscleScore[] {
  const s = useStore();
  return useMemo(() => {
    const extras: { date: string; title: string }[] = [];
    for (const [date, ids] of Object.entries(s.habitLog)) if (ids.includes(PUSHUPS.id)) extras.push({ date, title: PUSHUPS.title });
    if (s.ai.device)
      for (const [date, ids] of Object.entries(s.done))
        if (ids.includes(`em-${date}`)) {
          const e = emergencyFor(date, s.ai.device);
          if (e) extras.push({ date, title: e.quest.title });
        }
    return muscleScores({ done: s.done, lifts: s.lifts, extras, today: s.today });
  }, [s.done, s.lifts, s.habitLog, s.ai.device, s.today]);
}

/** Under the weekly target. Focus muscles first. */
export function weakSpots(scores: MuscleScore[]) {
  return scores
    .filter((m) => m.weekSets < WEEKLY_SETS.low)
    .sort((a, b) => Number(FOCUS.includes(b.key)) - Number(FOCUS.includes(a.key)) || a.weekSets - b.weekSets);
}

const NEUTRAL = colors.surfaceHi;

/** 0 for untrained, then up to 1 by level 8. */
const glowOf = (m?: MuscleScore) => (!m || m.points === 0 ? 0 : 0.15 + 0.85 * Math.min(1, (m.level - 1) / 7));

function Region({ m, weak, children }: { m?: MuscleScore; weak: boolean; children: (p: object) => React.ReactNode }) {
  const g = glowOf(m);
  const tone = m && m.level >= 10 ? colors.gold : colors.primary;
  return (
    <G>
      {g > 0 ? children({ fill: 'none', stroke: tone, strokeOpacity: 0.12 + 0.25 * g, strokeWidth: 3 + 5 * g }) : null}
      {children({
        fill: g > 0 ? tone : NEUTRAL,
        fillOpacity: g > 0 ? 0.12 + 0.85 * g : 1,
        stroke: weak ? colors.danger : g > 0 ? tone : colors.border,
        strokeWidth: weak ? 1.6 : 1,
        strokeDasharray: weak ? '3 2' : undefined,
      })}
    </G>
  );
}

/** One side of the body, mirrored into a pair. */
const Pair = ({ children }: { children: React.ReactNode }) => (
  <>
    {children}
    <G transform="translate(120,0) scale(-1,1)">{children}</G>
  </>
);

function Figure({ side, by, weak }: { side: 'front' | 'back'; by: Record<string, MuscleScore>; weak: Set<string> }) {
  const r = (k: Muscle, draw: (p: object) => React.ReactNode) => <Region m={by[k]} weak={weak.has(k)} children={draw} />;
  const plain = { fill: NEUTRAL, stroke: colors.border, strokeWidth: 1 };
  return (
    <Svg width="100%" height="100%" viewBox="0 0 120 250">
      {/* Head, neck, forearms and hands: not scored. */}
      <Circle cx={60} cy={18} r={12} {...plain} />
      <Rect x={54} y={29} width={12} height={10} rx={3} {...plain} />
      <Pair>
        <Ellipse cx={26} cy={106} rx={5.5} ry={15} {...plain} />
        <Circle cx={24} cy={127} r={4.5} {...plain} />
      </Pair>
      {side === 'front' ? (
        <>
          <Pair>
            {r('shoulders', (p) => (
              <Ellipse cx={36} cy={50} rx={10} ry={9} {...p} />
            ))}
            {r('chest', (p) => (
              <Path d="M59,44 L46,45 Q38,55 44,66 Q52,70 59,68 Z" {...p} />
            ))}
            {r('biceps', (p) => (
              <Ellipse cx={30} cy={75} rx={6.5} ry={13} {...p} />
            ))}
            {r('quads', (p) => (
              <Path d="M58,118 L44,116 Q38,140 44,168 Q52,174 57,166 Z" {...p} />
            ))}
            <Ellipse cx={49} cy={200} rx={6.5} ry={20} {...plain} />
            <Ellipse cx={49} cy={232} rx={7} ry={4} {...plain} />
          </Pair>
          {r('core', (p) => (
            <Rect x={47} y={71} width={26} height={42} rx={7} {...p} />
          ))}
          <Path d="M60,74 L60,110 M49,85 L71,85 M49,98 L71,98" stroke={colors.bg} strokeWidth={1.2} strokeOpacity={0.6} />
        </>
      ) : (
        <>
          <Pair>
            {r('shoulders', (p) => (
              <Ellipse cx={36} cy={50} rx={10} ry={9} {...p} />
            ))}
            {r('triceps', (p) => (
              <Ellipse cx={30} cy={75} rx={6.5} ry={13} {...p} />
            ))}
            {r('glutes', (p) => (
              <Ellipse cx={51} cy={114} rx={10} ry={11} {...p} />
            ))}
            {r('hamstrings', (p) => (
              <Path d="M58,127 L44,126 Q40,148 45,168 Q52,172 57,165 Z" {...p} />
            ))}
            {r('calves', (p) => (
              <Ellipse cx={49} cy={196} rx={7} ry={18} {...p} />
            ))}
            <Ellipse cx={49} cy={232} rx={7} ry={4} {...plain} />
          </Pair>
          {r('back', (p) => (
            <Path d="M45,42 L75,42 L83,56 L74,98 L46,98 L37,56 Z" {...p} />
          ))}
          <Path d="M60,46 L60,96" stroke={colors.bg} strokeWidth={1.2} strokeOpacity={0.6} />
        </>
      )}
    </Svg>
  );
}

export function BodyMap({ scores }: { scores: MuscleScore[] }) {
  const by = Object.fromEntries(scores.map((m) => [m.key, m]));
  const weak = new Set(
    weakSpots(scores)
      .filter((m) => FOCUS.includes(m.key))
      .map((m) => m.key),
  );
  return (
    <View>
      <View style={styles.figures} accessibilityLabel="Body map. Brighter muscles have higher levels.">
        {(['front', 'back'] as const).map((side) => (
          <View key={side} style={styles.figure}>
            <View style={styles.art}>
              <Figure side={side} by={by} weak={weak} />
            </View>
            <Text style={styles.side}>{side === 'front' ? 'Front' : 'Back'}</Text>
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        <Text style={styles.legendText}>Brighter means a higher level.</Text>
        {weak.size ? <Text style={[styles.legendText, { color: colors.danger }]}>Dashed red: a focus muscle under 10 sets this week.</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  figures: { flexDirection: 'row', justifyContent: 'space-around', marginTop: space.sm },
  figure: { width: '46%', alignItems: 'center' },
  art: { width: '100%', aspectRatio: 120 / 250 },
  side: { ...type.sub, color: colors.muted, marginTop: 4 },
  legend: { marginTop: space.md, gap: 2 },
  legendText: { ...type.sub, fontSize: 12, color: colors.muted, textAlign: 'center' },
});
