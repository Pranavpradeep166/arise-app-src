// Hand-drawn (in code) System art: rune circle emblem, tab icons, stat radar and drifting embers.
import { ReactNode } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { colors, fonts, glow } from '../lib/theme';
import { NeonPath } from './ui';

// Eight original rune shapes in a 10×14 box; mixed around the ring so it reads as script, not pattern.
const RUNES = [
  'M5,0 V14 M5,4 L10,0 M5,8 L0,4',
  'M0,0 L10,14 M10,0 L0,14 M0,7 H10',
  'M0,14 V0 L10,7 L0,14',
  'M5,0 V14 M0,3 L5,7 L10,3',
  'M0,0 V14 M0,0 L10,5 L0,9',
  'M2,0 L8,7 L2,14 M8,0 V14',
  'M5,0 L10,7 L5,14 L0,7 Z',
  'M0,14 L5,0 L10,14 M2,9 H8',
];

/** A slowly turning circle of runes with anything in the middle. */
export function RuneRing({ size, color = colors.primary, children, spin = true }: { size: number; color?: string; children?: ReactNode; spin?: boolean }) {
  const reduced = useReducedMotion();
  const c = size / 2;
  const rOuter = c - 4;
  const rText = c - 15;
  const rInner = c - 26;
  const n = Math.max(12, Math.round(size / 9));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={
          spin && !reduced
            ? {
                ...(StyleSheet.absoluteFill as object),
                animationName: { from: { transform: [{ rotate: '0deg' }] }, to: { transform: [{ rotate: '360deg' }] } },
                animationDuration: '90s',
                animationIterationCount: 'infinite',
                animationTimingFunction: 'linear',
              }
            : (StyleSheet.absoluteFill as object)
        }
      >
        <Svg width={size} height={size}>
          <NeonPath d={circlePath(c, c, rOuter)} color={color} width={1.4} />
          <Path d={circlePath(c, c, rOuter - 4)} stroke={color} strokeOpacity={0.35} strokeWidth={1} fill="none" />
          <NeonPath d={circlePath(c, c, rInner)} color={color} width={1.1} />
          {Array.from({ length: n }, (_, i) => {
            const deg = (360 / n) * i;
            return (
              <G key={i} transform={`rotate(${deg} ${c} ${c}) translate(${c - 3.5} ${c - rText - 5}) scale(0.7)`}>
                <Path d={RUNES[(i * 5) % RUNES.length]} stroke={colors.glow} strokeWidth={1.4} fill="none" strokeLinecap="round" />
              </G>
            );
          })}
        </Svg>
      </Animated.View>
      {children}
    </View>
  );
}

const circlePath = (cx: number, cy: number, r: number) => `M${cx - r},${cy} a${r},${r} 0 1,0 ${r * 2},0 a${r},${r} 0 1,0 ${-r * 2},0`;

/** Stand-in for a character portrait: a rune circle around a glowing crest bearing the rank letter. */
export function Emblem({ size = 132, rank, color = colors.primary }: { size?: number; rank: string; color?: string }) {
  const s = size * 0.42;
  const d = `M${s / 2},2 L${s - 2},${s * 0.3} V${s * 0.62} L${s / 2},${s - 2} L2,${s * 0.62} V${s * 0.3} Z`;
  return (
    <RuneRing size={size} color={color}>
      <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityLabel={`Rank ${rank}`}>
        <Svg width={s} height={s} style={StyleSheet.absoluteFill}>
          <NeonPath d={d} color={color} width={1.4} fill={`${color}22`} />
        </Svg>
        <Text style={[styles.rank, { fontSize: s * 0.46, color: colors.text, textShadowColor: color }]}>{rank}</Text>
      </View>
    </RuneRing>
  );
}

/** The hunter's portrait inside the rune circle, with a small rank crest at the bottom. */
export function Avatar({ size = 150, rank, color = colors.primary }: { size?: number; rank: string; color?: string }) {
  const d = size * 0.6;
  const b = size * 0.22;
  const hex = `M${b / 2},1.5 L${b - 1.5},${b * 0.28} V${b * 0.72} L${b / 2},${b - 1.5} L1.5,${b * 0.72} V${b * 0.28} Z`;
  return (
    <RuneRing size={size} color={color}>
      <View style={{ width: d, height: d }} accessible accessibilityLabel={`Hunter portrait, rank ${rank}`}>
        <Image
          source={require('../../assets/avatar.jpg')}
          style={{ width: d, height: d, borderRadius: d / 2, borderWidth: 1.5, borderColor: colors.glow }}
        />
        <View style={{ position: 'absolute', width: b, height: b, left: (d - b) / 2, bottom: -b * 0.45, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={b} height={b} style={StyleSheet.absoluteFill}>
            <Path d={hex} stroke={color} strokeWidth={1.4} fill={colors.bg} />
          </Svg>
          <Text style={[styles.rank, { fontSize: b * 0.46, color: colors.text }]}>{rank}</Text>
        </View>
      </View>
    </RuneRing>
  );
}

export type IconName = 'dash' | 'quest' | 'status' | 'body';
const ICONS: Record<IconName, string> = {
  dash: 'M12,2 L21,12 L12,22 L3,12 Z M12,8 L16,12 L12,16 L8,12 Z',
  quest: 'M19,3 L21,5 L9,17 L7,15 Z M5,13 L11,19 M4,20 L7,17 M3,21 L4,20',
  status: 'M12,2 L22,12 L12,22 L2,12 Z M12,6 L18,12 L12,18 L6,12 Z M12,2 V22 M2,12 H22',
  body: 'M3,9 V15 M6,7 V17 M6,12 H18 M18,7 V17 M21,9 V15',
};

export function TabIcon({ name, color, active }: { name: IconName; color: string; active: boolean }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      {active ? <Path d={ICONS[name]} stroke={color} strokeOpacity={0.3} strokeWidth={4} fill="none" strokeLinejoin="round" strokeLinecap="round" /> : null}
      <Path d={ICONS[name]} stroke={color} strokeWidth={1.6} fill="none" strokeLinejoin="round" strokeLinecap="round" />
    </Svg>
  );
}

/** Four-axis attribute radar (top, right, bottom, left). */
export function Radar({ size, axes }: { size: number; axes: { label: string; value: number; color: string }[] }) {
  const c = size / 2;
  const R = c - 34;
  const pts = (scale: (i: number) => number) =>
    axes.map((_, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length;
      return [c + Math.cos(a) * R * scale(i), c + Math.sin(a) * R * scale(i)] as const;
    });
  const poly = (p: readonly (readonly [number, number])[]) => `M${p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L')} Z`;
  const shape = pts((i) => Math.max(0.08, Math.min(1, axes[i].value)));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        {[0.25, 0.5, 0.75, 1].map((k) => (
          <Path key={k} d={poly(pts(() => k))} stroke={colors.primary} strokeOpacity={k === 1 ? 0.5 : 0.18} strokeWidth={1} fill="none" />
        ))}
        {pts(() => 1).map(([x, y], i) => (
          <Path key={i} d={`M${c},${c} L${x},${y}`} stroke={colors.primary} strokeOpacity={0.18} strokeWidth={1} />
        ))}
        <NeonPath d={poly(shape)} color={colors.glow} width={1.6} fill={`${colors.primary}40`} />
        {shape.map(([x, y], i) => (
          <G key={i}>
            <Circle cx={x} cy={y} r={7} fill={axes[i].color} fillOpacity={0.25} />
            <Circle cx={x} cy={y} r={3.5} fill={axes[i].color} />
          </G>
        ))}
      </Svg>
      {pts(() => 1).map(([x, y], i) => {
        const dx = x - c;
        const dy = y - c;
        return (
          <Text
            key={axes[i].label}
            style={[
              styles.axis,
              { left: x + Math.sign(dx) * 18 - 30, top: y + Math.sign(dy) * 16 - 9, color: axes[i].color },
            ]}
          >
            {axes[i].label}
          </Text>
        );
      })}
    </View>
  );
}

/** A handful of embers drifting up behind a hero. Purely decorative; skipped under Reduce Motion. */
export function Embers({ count = 10, height = 200 }: { count?: number; height?: number }) {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, i) => {
        const left = `${(i * 37 + 11) % 100}%` as const;
        const sizePx = 2 + (i % 3);
        return (
          <Animated.View
            key={i}
            style={{
              position: 'absolute',
              bottom: 8,
              left,
              width: sizePx,
              height: sizePx,
              borderRadius: sizePx,
              backgroundColor: colors.glow,
              ...glow(colors.primary, 1, 6),
              animationName: {
                from: { transform: [{ translateY: 0 }], opacity: 0 },
                '20%': { opacity: 0.9 },
                to: { transform: [{ translateY: -height }], opacity: 0 },
              },
              animationDuration: `${4 + (i % 4)}s`,
              animationDelay: `${(i * 0.7) % 4}s`,
              animationFillMode: 'backwards', // stay hidden during the delay
              animationIterationCount: 'infinite',
              animationTimingFunction: 'linear',
            }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  rank: { fontFamily: fonts.displayHeavy, textShadowRadius: 12, textShadowOffset: { width: 0, height: 0 } },
  axis: { position: 'absolute', width: 60, textAlign: 'center', fontFamily: fonts.display, fontSize: 13, letterSpacing: 1 },
});
