import { Cinzel_500Medium, Cinzel_700Bold, Cinzel_900Black, useFonts } from '@expo-google-fonts/cinzel';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import { DarkTheme, ErrorBoundaryProps, Stack, ThemeProvider } from 'expo-router';
import { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { AwakenScene } from '../components/AwakenScene';
import { preloadMoments } from '../components/LottieMoment';
import { initNotifications } from '../lib/reminders';
import { StoreProvider } from '../lib/store';
import { MAX_WIDTH, colors } from '../lib/theme';

initNotifications();
if (typeof window !== 'undefined') preloadMoments(); // big animations, fetched once in the background

// Transparent navigator background so the abyss backdrop shows through every screen (white by default on web).
const THEME = { ...DarkTheme, colors: { ...DarkTheme.colors, background: 'transparent', card: colors.bg, primary: colors.primary } };

/** Full-bleed abyss backdrop: a violet bloom up top and faint arcane rings, behind the centred app column. */
function Backdrop() {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} pointerEvents="none">
    {/* The wallpaper, kept very faint so text contrast on every screen is unchanged. */}
    <Image source={require('../../assets/wallpaper.jpg')} resizeMode="cover" style={styles.wall} />
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id="bloom" cx="50%" cy="0%" r="75%">
          <Stop offset="0" stopColor={colors.primary} stopOpacity={0.22} />
          <Stop offset="1" stopColor={colors.bg} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="70%" fill="url(#bloom)" />
      <Circle cx="50%" cy="18%" r="210" stroke={colors.primary} strokeOpacity={0.07} strokeWidth={1} fill="none" />
      <Circle cx="50%" cy="18%" r="260" stroke={colors.primary} strokeOpacity={0.05} strokeWidth={1} strokeDasharray="2 8" fill="none" />
    </Svg>
    </View>
  );
}

/**
 * Shown instead of a blank screen if something crashes. Your data is untouched; this offers a retry
 * and a way to copy the raw save out, just in case.
 */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const raw = await AsyncStorage.getItem('arise:v1').catch(() => null);
    if (raw) {
      await Clipboard.setStringAsync(raw);
      setCopied(true);
    }
  };
  return (
    <View style={styles.crash}>
      <Text style={styles.crashTitle}>Something broke.</Text>
      <Text style={styles.crashBody}>Your progress is safe on this phone. Try again, or copy your data as a backup first.</Text>
      <Text style={styles.crashError} numberOfLines={4}>
        {error.message}
      </Text>
      <Pressable onPress={retry} style={styles.crashBtn} accessibilityRole="button">
        <Text style={styles.crashBtnText}>Try again</Text>
      </Pressable>
      <Pressable onPress={copy} style={styles.crashBtn} accessibilityRole="button">
        <Text style={[styles.crashBtnText, { color: colors.textDim }]}>{copied ? 'Data copied' : 'Copy my data'}</Text>
      </Pressable>
    </View>
  );
}

export default function RootLayout() {
  const [loaded] = useFonts({ Cinzel_500Medium, Cinzel_700Bold, Cinzel_900Black });
  return (
    <SafeAreaProvider>
      <ThemeProvider value={THEME}>
      <StoreProvider>
        <StatusBar style="light" />
        <View style={styles.root}>
          <Backdrop />
          {/* On a laptop or tablet the app stays a phone-width column, centred. */}
          <View style={styles.column}>
            {loaded ? (
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}>
                <Stack.Screen name="index" />
                <Stack.Screen name="profile" options={{ presentation: 'modal', contentStyle: { backgroundColor: colors.bg } }} />
                <Stack.Screen name="reminders" options={{ presentation: 'modal', contentStyle: { backgroundColor: colors.bg } }} />
                <Stack.Screen name="plan" options={{ presentation: 'modal', contentStyle: { backgroundColor: colors.bg } }} />
                <Stack.Screen name="skills" options={{ presentation: 'modal', contentStyle: { backgroundColor: colors.bg } }} />
                <Stack.Screen name="muscles" options={{ presentation: 'modal', contentStyle: { backgroundColor: colors.bg } }} />
                <Stack.Screen name="backup" options={{ presentation: 'modal', contentStyle: { backgroundColor: colors.bg } }} />
              </Stack>
            ) : null}
          </View>
          {loaded ? <AwakenScene /> : null}
        </View>
      </StoreProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  crash: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: 32 },
  crashTitle: { fontSize: 28, fontWeight: '700', color: colors.text },
  crashBody: { fontSize: 16, lineHeight: 22, color: colors.textDim, marginTop: 12 },
  crashError: { fontSize: 13, color: colors.muted, marginTop: 16, fontFamily: 'Menlo' },
  crashBtn: { minHeight: 48, justifyContent: 'center', marginTop: 12 },
  crashBtnText: { fontSize: 17, fontWeight: '600', color: colors.primary },
  wall: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0.1 },
  root: { flex: 1, backgroundColor: colors.bg },
  column: { flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
});
