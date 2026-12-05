import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LevelUp } from '../components/LevelUp';
import { WeeklyCheckin } from '../components/WeeklyCheckin';
import { needsCheckin } from '../lib/checkin';
import { useStore } from '../lib/store';
import { colors, fonts, glow } from '../lib/theme';
import { BodyScreen } from '../screens/BodyScreen';
import { Onboarding } from '../screens/Onboarding';
import { QuestScreen } from '../screens/QuestScreen';
import { StatusScreen } from '../screens/StatusScreen';

type Tab = 'quest' | 'status' | 'body';
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'quest', label: 'QUEST', icon: '◆' },
  { key: 'status', label: 'STATUS', icon: '▲' },
  { key: 'body', label: 'BODY', icon: '●' },
];

export default function Home() {
  const s = useStore();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('quest');
  // Pinned after submitting, so the verdict stays up even though the weigh-in is no longer due.
  const [checkinPinned, setCheckinPinned] = useState(false);
  const [checkinClosed, setCheckinClosed] = useState(false);
  const due = s.ready && !!s.profile && s.levelUp == null && s.checkinSnoozedOn !== s.today && needsCheckin(s.weights, s.today);
  const showCheckin = !checkinClosed && (due || checkinPinned);

  if (!s.ready) {
    return (
      <View style={[styles.root, styles.center]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!s.profile) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <Onboarding />
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <LinearGradient colors={[`${colors.primary}18`, 'transparent']} style={styles.topGlow} pointerEvents="none" />
      <View style={{ flex: 1 }}>
        {tab === 'quest' && <QuestScreen />}
        {tab === 'status' && <StatusScreen />}
        {tab === 'body' && <BodyScreen onEditProfile={() => router.push('/profile')} onReminders={() => router.push('/reminders')} />}
      </View>

      <View style={[styles.tabBarWrap, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={styles.tabBar}>
          {TABS.map((t) => {
            const active = t.key === tab;
            return (
              <Pressable key={t.key} onPress={() => setTab(t.key)} style={styles.tab}>
                <Text style={[styles.tabIcon, active && { color: colors.primary, ...glow(colors.primary, 1) }]}>{t.icon}</Text>
                <Text style={[styles.tabLabel, active && { color: colors.primary }]}>{t.label}</Text>
                {active ? <View style={[styles.tabIndicator, glow(colors.primary, 1)]} /> : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      <LevelUp level={s.levelUp} onClose={s.dismissLevelUp} />
      {showCheckin ? <WeeklyCheckin onSubmitted={() => setCheckinPinned(true)} onClose={() => setCheckinClosed(true)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  topGlow: { position: 'absolute', top: 0, left: 0, right: 0, height: 260 },
  tabBarWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16 },
  tabBar: {
    flexDirection: 'row',
    height: 64,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(12,16,32,0.97)',
    ...glow(colors.primary, 0.15),
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabIcon: { color: colors.muted, fontSize: 16 },
  tabLabel: { fontFamily: fonts.mono, color: colors.muted, fontSize: 10, letterSpacing: 2, fontWeight: '700' },
  tabIndicator: { position: 'absolute', bottom: 6, width: 18, height: 2, borderRadius: 1, backgroundColor: colors.primary },
});
