import { Cinzel_500Medium, Cinzel_700Bold, Cinzel_900Black, useFonts } from '@expo-google-fonts/cinzel';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Image, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { initNotifications } from '../lib/reminders';
import { StoreProvider } from '../lib/store';
import { MAX_WIDTH, colors } from '../lib/theme';

initNotifications();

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
              </Stack>
            ) : null}
          </View>
        </View>
      </StoreProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  wall: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0.1 },
  root: { flex: 1, backgroundColor: colors.bg },
  column: { flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
});
