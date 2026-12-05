import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Animated, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { rankFor } from '../lib/game';
import { colors, fonts, glow } from '../lib/theme';
import { Label } from './ui';

export function LevelUp({ level, onClose }: { level: number | null; onClose: () => void }) {
  const scale = useState(() => new Animated.Value(0.6))[0];
  const fade = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    if (level == null) return;
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    scale.setValue(0.6);
    fade.setValue(0);
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 5, useNativeDriver: true }),
      Animated.timing(fade, { toValue: 1, duration: 300, useNativeDriver: true }),
    ]).start();
  }, [level, scale, fade]);

  if (level == null) return null;
  const rank = rankFor(level);

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Animated.View style={[styles.card, glow(colors.gold, 0.8), { opacity: fade, transform: [{ scale }] }]}>
          <Label style={{ color: colors.gold }}>[ System Notice ]</Label>
          <Text style={styles.title}>LEVEL UP</Text>
          <Text style={styles.level}>{level}</Text>
          <View style={styles.divider} />
          <Text style={styles.body}>
            Rank {rank.rank} · {rank.title}
          </Text>
          <Text style={styles.hint}>All stats grow with every quest you clear.</Text>
          <Label style={{ marginTop: 20 }}>Tap to continue</Label>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2,3,8,0.88)', alignItems: 'center', justifyContent: 'center', padding: 32 },
  card: {
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.gold,
    backgroundColor: colors.bgRaised,
  },
  title: { fontFamily: fonts.mono, color: colors.gold, fontSize: 28, fontWeight: '800', letterSpacing: 8, marginTop: 12 },
  level: { fontFamily: fonts.mono, color: colors.text, fontSize: 88, fontWeight: '800', lineHeight: 100 },
  divider: { height: 1, width: '60%', backgroundColor: `${colors.gold}55`, marginVertical: 12 },
  body: { fontFamily: fonts.mono, color: colors.text, fontSize: 15, letterSpacing: 1 },
  hint: { color: colors.textDim, fontSize: 13, marginTop: 6, textAlign: 'center' },
});
