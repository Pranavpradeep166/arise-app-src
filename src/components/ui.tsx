import { LinearGradient } from 'expo-linear-gradient';
import { Children, Fragment, ReactNode, useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { colors, fonts, glow, radius, space } from '../lib/theme';

/** The signature "System window": thin glowing frame with corner ticks. */
export function Panel({
  children,
  title,
  accent = colors.primary,
  style,
}: {
  children: ReactNode;
  title?: string;
  accent?: string;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.panelOuter, glow(accent, 0.25), style]}>
      <LinearGradient
        colors={[`${accent}55`, `${accent}10`, `${accent}40`]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.panelBorder}
      >
        <View style={styles.panelInner}>
          {title ? (
            <View style={styles.panelHeader}>
              <View style={[styles.headerTick, { backgroundColor: accent }]} />
              <Text style={[styles.panelTitle, { color: accent }]}>{title}</Text>
              <View style={[styles.headerLine, { backgroundColor: `${accent}40` }]} />
            </View>
          ) : null}
          {children}
        </View>
      </LinearGradient>
      <Corner pos="tl" color={accent} />
      <Corner pos="br" color={accent} />
    </View>
  );
}

function Corner({ pos, color }: { pos: 'tl' | 'br'; color: string }) {
  const base: ViewStyle = { position: 'absolute', width: 12, height: 12, borderColor: color };
  const s: ViewStyle =
    pos === 'tl'
      ? { top: -1, left: -1, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: radius.md }
      : { bottom: -1, right: -1, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: radius.md };
  return <View pointerEvents="none" style={[base, s]} />;
}

export function Bar({ value, color = colors.primary, height = 8 }: { value: number; color?: string; height?: number }) {
  const w = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(w, { toValue: Math.max(0, Math.min(1, value)), duration: 600, useNativeDriver: false }).start();
  }, [value, w]);
  return (
    <View style={[styles.barTrack, { height, borderRadius: height / 2 }]}>
      <Animated.View
        style={{
          height,
          borderRadius: height / 2,
          width: w.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
          overflow: 'hidden',
          ...glow(color, 0.8),
        }}
      >
        <LinearGradient colors={[`${color}AA`, color]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
      </Animated.View>
    </View>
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

export function Mono({ children, style }: { children: ReactNode; style?: TextStyle | TextStyle[] }) {
  return <Text style={[styles.mono, style]}>{children}</Text>;
}

export function Label({ children, style }: { children: ReactNode; style?: TextStyle }) {
  return <Text style={[styles.label, style]}>{children}</Text>;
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
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        { borderColor: tone, opacity: disabled ? 0.35 : pressed ? 0.75 : 1 },
        !disabled && glow(tone, 0.5),
      ]}
    >
      <LinearGradient colors={[`${tone}33`, `${tone}11`]} style={StyleSheet.absoluteFill} />
      <Text style={[styles.btnText, { color: tone }]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        active && { borderColor: colors.primary, backgroundColor: `${colors.primary}22`, ...glow(colors.primary, 0.4) },
      ]}
    >
      <Text style={[styles.chipText, active && { color: colors.primary }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: {
    backgroundColor: colors.slab,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.hairline,
    overflow: 'hidden',
  },
  groupRule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline },
  panelOuter: { borderRadius: radius.md },
  panelBorder: { borderRadius: radius.md, padding: 1 },
  panelInner: { backgroundColor: 'rgba(10,13,24,0.96)', borderRadius: radius.md - 1, padding: space.lg },
  panelHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: space.md, gap: space.sm },
  headerTick: { width: 3, height: 12, borderRadius: 2 },
  panelTitle: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 2.5, fontWeight: '700' },
  headerLine: { flex: 1, height: 1 },
  barTrack: { backgroundColor: colors.surfaceHi, overflow: 'hidden', width: '100%' },
  mono: { fontFamily: fonts.mono, color: colors.text },
  label: { fontFamily: fonts.mono, color: colors.muted, fontSize: 11, letterSpacing: 2, textTransform: 'uppercase' },
  btn: {
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  btnText: { fontFamily: fonts.mono, fontWeight: '700', letterSpacing: 3, fontSize: 14 },
  chip: {
    paddingHorizontal: space.lg,
    height: 40,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  chipText: { fontFamily: fonts.mono, color: colors.textDim, fontSize: 13, letterSpacing: 1 },
});
