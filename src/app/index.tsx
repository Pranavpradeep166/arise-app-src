import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg from 'react-native-svg';
import { IconName, TabIcon } from '../components/art';
import { LevelUp } from '../components/LevelUp';
import { RankUp } from '../components/Motivation';
import { TitleUnlock } from '../components/Boosts';
import { chamfer, NeonPath } from '../components/ui';
import { WeeklyCheckin } from '../components/WeeklyCheckin';
import { needsCheckin } from '../lib/checkin';
import { useStore } from '../lib/store';
import { colors, fonts } from '../lib/theme';
import { BodyScreen } from '../screens/BodyScreen';
import { Dashboard } from '../screens/Dashboard';
import { Onboarding } from '../screens/Onboarding';
import { QuestScreen } from '../screens/QuestScreen';
import { StatusScreen } from '../screens/StatusScreen';

type Tab = 'home' | 'quest' | 'status' | 'body';
const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'home', label: 'Hunter', icon: 'dash' },
  { key: 'quest', label: 'Quests', icon: 'quest' },
  { key: 'status', label: 'Status', icon: 'status' },
  { key: 'body', label: 'Body', icon: 'body' },
];

export default function Home() {
  const s = useStore();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('home');
  const [barW, setBarW] = useState(0);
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
      {/* Tabs swap instantly: they're peers, and you switch them dozens of times a day. */}
      <View style={{ flex: 1 }}>
        {tab === 'home' && <Dashboard onOpenQuests={() => setTab('quest')} />}
        {tab === 'quest' && <QuestScreen />}
        {tab === 'status' && <StatusScreen />}
        {tab === 'body' && <BodyScreen onEditProfile={() => router.push('/profile')} onReminders={() => router.push('/reminders')} />}
      </View>

      <View style={[styles.tabBarWrap, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View style={styles.tabBar} accessibilityRole="tablist" onLayout={(e) => setBarW(e.nativeEvent.layout.width)}>
          {barW > 0 ? (
            <Svg width={barW} height={64} style={StyleSheet.absoluteFill} pointerEvents="none">
              <NeonPath d={chamfer(barW, 64, 14, 1.5)} color={colors.primary} width={1} fill="rgba(12,8,22,0.97)" />
            </Svg>
          ) : null}
          {TABS.map((t) => {
            const active = t.key === tab;
            const c = active ? colors.glow : colors.muted;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={styles.tab}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={t.label}
              >
                <TabIcon name={t.icon} color={c} active={active} />
                <Text style={[styles.tabLabel, { color: c }]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <LevelUp level={s.levelUp} onClose={s.dismissLevelUp} />
      <RankUp />
      <TitleUnlock />
      {showCheckin ? <WeeklyCheckin onSubmitted={() => setCheckinPinned(true)} onClose={() => setCheckinClosed(true)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  tabBarWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14 },
  tabBar: { flexDirection: 'row', height: 64 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { fontFamily: fonts.display, fontSize: 11, letterSpacing: 0.8 },
});
