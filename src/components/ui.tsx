import { Children, Fragment, ReactNode, useState } from 'react';
import { LayoutChangeEvent, Pressable, PressableProps, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import Animated, { cubicBezier, useReducedMotion } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop } from 'react-native-svg';
import { sfx } from '../lib/sfx';
import { colors, fonts, glow, space, type } from '../lib/theme';

const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);

/** Rectangle with chamfered (cut) corners, the base shape of every System frame. */
export function chamfer(w: number, h: number, c: number, inset = 0) {
  const a = inset;
  const r = w - inset;
  const b = h - inset;
  return `M${a + c},${a} H${r - c} L${r},${a + c} V${b - c} L${r - c},${b} H${a + c} L${a},${b - c} V${a + c} Z`;
}

/** Three stacked strokes fake a neon bloom without blur filters, so it looks the same on iOS, Android and web. */
export function NeonPath({ d, color, width = 1.25, fill }: { d: string; color: string; width?: number; fill?: string }) {
  return (
    <>
      {fill ? <Path d={d} fill={fill} /> : null}
      <Path d={d} stroke={color} strokeOpacity={0.1} strokeWidth={width * 6} fill="none" strokeLinejoin="round" />
      <Path d={d} stroke={color} strokeOpacity={0.25} strokeWidth={width * 2.6} fill="none" strokeLinejoin="round" />
      <Path d={d} stroke={color} strokeWidth={width} fill="none" strokeLinejoin="round" />
    </>
  );
}

function useSize() {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - size.w) > 0.5 || Math.abs(height - size.h) > 0.5) setSize({ w: width, h: height });
  };
  return [size, onLayout] as const;
}

/**
 * The signature "System window": an obsidian panel with cut corners, a violet neon edge,
 * corner flourishes and an optional engraved title plaque that sits on the top edge.
 */
export function Panel({
  children,
  title,
  accent = colors.primary,
  style,
  padded = true,
}: {
  children: ReactNode;
  title?: string;
  accent?: string;
  style?: ViewStyle;
  padded?: boolean;
}) {
  const [{ w, h }, onLayout] = useSize();
  const C = 12;
  return (
    <View style={[{ marginTop: title ? 10 : 0 }, style]}>
      <View onLayout={onLayout} style={[styles.panel, padded && styles.panelPad, title ? { paddingTop: space.xl } : null]}>
        {w > 0 ? (
          <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <SvgGradient id="pfill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.surfaceHi} stopOpacity={0.96} />
                <Stop offset="1" stopColor={colors.surface} stopOpacity={0.96} />
              </SvgGradient>
            </Defs>
            <NeonPath d={chamfer(w, h, C, 1.5)} color={accent} fill="url(#pfill)" width={1} />
            {/* inner hairline */}
            <Path d={chamfer(w, h, C - 2, 6)} stroke={accent} strokeOpacity={0.18} strokeWidth={1} fill="none" />
            {/* corner flourishes */}
            <Path d={`M4,${C + 14} V${C + 2} L${C + 2},4 H${C + 14}`} stroke={colors.glow} strokeWidth={2} fill="none" />
            <Path d={`M${w - 4},${h - C - 14} V${h - C - 2} L${w - C - 2},${h - 4} H${w - C - 14}`} stroke={colors.glow} strokeWidth={2} fill="none" />
          </Svg>
        ) : null}
        {children}
      </View>
      {title ? <Plaque text={title} accent={accent} /> : null}
    </View>
  );
}

/** Engraved title tab that straddles a panel's top edge. */
function Plaque({ text, accent }: { text: string; accent: string }) {
  const [{ w, h }, onLayout] = useSize();
  return (
    <View style={styles.plaqueWrap} pointerEvents="none">
      <View onLayout={onLayout} style={styles.plaque}>
        {w > 0 ? (
          <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
            <NeonPath d={chamfer(w, h, 7, 1)} color={accent} fill={colors.bgRaised} width={1} />
          </Svg>
        ) : null}
        <Text style={[styles.plaqueText, { color: colors.text }]} accessibilityRole="header">
          {text}
        </Text>
      </View>
    </View>
  );
}

/** Ornamental divider: a line that tapers into a central diamond. */
export function Flourish({ color = colors.primary, width = 220 }: { color?: string; width?: number }) {
  const m = width / 2;
  return (
    <Svg width={width} height={16} style={{ alignSelf: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <NeonPath d={`M0,8 H${m - 16} M${m + 16},8 H${width}`} color={color} width={0.8} />
      <NeonPath d={`M${m},1 L${m + 7},8 L${m},15 L${m - 7},8 Z`} color={color} width={1.1} fill={colors.bg} />
      <Path d={`M${m - 26},8 L${m - 18},4 M${m - 26},8 L${m - 18},12 M${m + 26},8 L${m + 18},4 M${m + 26},8 L${m + 18},12`} stroke={color} strokeWidth={1} />
    </Svg>
  );
}

/** Glowing progress bar. The fill is absolute and childless, so animating its width is cheap. */
export function Bar({ value, color = colors.primary, height = 8 }: { value: number; color?: string; height?: number }) {
  const reduced = useReducedMotion();
  const pct = `${Math.round(Math.max(0, Math.min(1, value)) * 1000) / 10}%` as const;
  return (
    <View style={[styles.barTrack, { height, borderRadius: height / 2 }]}>
      <Animated.View
        style={{
          ...styles.barFill,
          width: pct,
          borderRadius: height / 2,
          backgroundColor: color,
          ...glow(color, 0.9, 8),
          transitionProperty: 'width',
          transitionDuration: reduced ? 0 : 500,
          transitionTimingFunction: EASE_OUT,
        }}
      />
      <Animated.View
        style={{
          ...styles.barSheen,
          left: pct,
          height: height + 4,
          width: height + 4,
          borderRadius: (height + 4) / 2,
          marginLeft: -(height + 4) / 2,
          top: -2,
          opacity: value <= 0 ? 0 : 1,
          ...glow(colors.glow, 1, 10),
          transitionProperty: 'left',
          transitionDuration: reduced ? 0 : 500,
          transitionTimingFunction: EASE_OUT,
        }}
      />
    </View>
  );
}

/** Pressable with a 120ms scale-down on press-in and a soft click. */
export function PressScale({
  children,
  style,
  sound = true,
  onPress,
  ...rest
}: PressableProps & { style?: ViewStyle | ViewStyle[]; sound?: boolean; children: ReactNode }) {
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();
  return (
    <Pressable
      {...rest}
      onPress={(e) => {
        if (sound) sfx.play('click');
        onPress?.(e);
      }}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      pressRetentionOffset={12}
    >
      <Animated.View
        style={{
          ...StyleSheet.flatten(style),
          transform: [{ scale: pressed && !reduced ? 0.97 : 1 }],
          opacity: (StyleSheet.flatten(style)?.opacity ?? 1) * (pressed && reduced ? 0.8 : 1),
          transitionProperty: ['transform', 'opacity'],
          transitionDuration: 120,
          transitionTimingFunction: EASE_OUT,
        }}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

/** iOS-style inset grouped surface: one quiet slab, hairlines between rows. */
export function Group({ children, style, inset = 56 }: { children: ReactNode; style?: ViewStyle; inset?: number }) {
  const items = Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.group, style]}>
      {items.map((child, i) => (
        <Fragment key={i}>
          {i > 0 ? <View style={[styles.groupRule, { marginLeft: inset }]} /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

/** Numbers and data values: tabular SF figures. */
export function Mono({ children, style }: { children: ReactNode; style?: TextStyle | TextStyle[] }) {
  return <Text style={[styles.mono, style]}>{children}</Text>;
}

/** Small engraved label (Cinzel small caps). Never smaller than 11pt. */
export function Label({ children, style }: { children: ReactNode; style?: TextStyle }) {
  const flat = StyleSheet.flatten(style) ?? {};
  return <Text style={[styles.label, style, { fontSize: Math.max(11, flat.fontSize ?? 12) }]}>{children}</Text>;
}

export function Button({
  title,
  onPress,
  disabled,
  tone = colors.primary,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: string;
}) {
  const [{ w, h }, onLayout] = useSize();
  return (
    <PressScale onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} style={{ opacity: disabled ? 0.4 : 1 }}>
      <View onLayout={onLayout} style={styles.btn}>
        {w > 0 ? (
          <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
            <NeonPath d={chamfer(w, h, 10, 1.5)} color={tone} fill={`${tone}1A`} width={1.1} />
          </Svg>
        ) : null}
        <Text style={[styles.btnText, { color: tone === colors.textDim ? colors.text : tone }]}>{title}</Text>
      </View>
    </PressScale>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      style={[styles.chip, active ? { borderColor: colors.primary, backgroundColor: `${colors.primary}26`, ...glow(colors.primary, 0.5, 10) } : {}]}
    >
      <Text style={[styles.chipText, active && { color: colors.text }]}>{label}</Text>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  panel: { position: 'relative' },
  panelPad: { padding: space.lg + 2 },
  plaqueWrap: { position: 'absolute', top: -11, left: 0, right: 0, alignItems: 'center' },
  plaque: { paddingHorizontal: 16, height: 24, justifyContent: 'center', minWidth: 120, alignItems: 'center' },
  plaqueText: { ...type.plaque, textTransform: 'uppercase' },
  barTrack: { backgroundColor: '#211838', width: '100%', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  barFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  barSheen: { position: 'absolute', backgroundColor: '#F4EEFF' },
  group: {
    backgroundColor: colors.slab,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderHi,
    overflow: 'hidden',
  },
  groupRule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline },
  mono: { color: colors.text, fontWeight: '700', fontVariant: ['tabular-nums'] },
  label: { fontFamily: fonts.displayRegular, color: colors.muted, letterSpacing: 1.2, textTransform: 'uppercase' },
  btn: { height: 52, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontFamily: fonts.display, letterSpacing: 2, fontSize: 15, textTransform: 'uppercase' },
  chip: {
    paddingHorizontal: space.lg,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  chipText: { fontSize: 15, fontWeight: '600', color: colors.textDim },
});
