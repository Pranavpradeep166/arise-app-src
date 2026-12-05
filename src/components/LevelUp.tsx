import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { rankInfo } from '../lib/game';
import { activeTrial } from '../lib/progress';
import { useStore } from '../lib/store';
import { sfx } from '../lib/sfx';
import { colors, fonts, space } from '../lib/theme';
import { RuneRing } from './art';
import { LottieMoment } from './LottieMoment';
import { Flourish, Panel } from './ui';

const RAYS = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2;
  const r0 = 94;
  const r1 = i % 2 ? 112 : 128;
  return `M${130 + Math.cos(a) * r0},${130 + Math.sin(a) * r0} L${130 + Math.cos(a) * r1},${130 + Math.sin(a) * r1}`;
}).join(' ');

/** Rare, earned moment: this is where the delight budget goes. Burst, chime and a success haptic together. */
export function LevelUp({ level, onClose }: { level: number | null; onClose: () => void }) {
  const reduced = useReducedMotion();
  const s = useStore();

  useEffect(() => {
    if (level == null) return;
    sfx.play('levelup');
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [level]);

  if (level == null) return null;
  const rank = rankInfo(s.rank.earned);
  const trial = activeTrial(s.rank, level);

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel={`Level up. You reached level ${level}. Tap to continue.`}>
        {/* The rising-arrow animation behind the panel; Reduce Motion keeps just the drawn burst. */}
        {reduced ? null : <LottieMoment name="levelup" style={StyleSheet.absoluteFill} />}
        <Animated.View
          style={{
            width: '100%',
            maxWidth: 360,
            animationName: reduced
              ? { from: { opacity: 0 }, to: { opacity: 1 } }
              : { from: { opacity: 0, transform: [{ scale: 0.92 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } },
            animationDuration: '420ms',
            animationTimingFunction: 'ease-out',
          }}
        >
          <Panel title="System Notice" accent={colors.gold}>
            <Text style={styles.title}>Level Up</Text>
            <View style={styles.burstWrap}>
              <Animated.View
                style={{
                  position: 'absolute',
                  animationName: reduced
                    ? { from: { opacity: 0.6 }, to: { opacity: 0.6 } }
                    : { from: { opacity: 0, transform: [{ scale: 0.6 }] }, '40%': { opacity: 1 }, to: { opacity: 0.5, transform: [{ scale: 1.08 }] } },
                  animationDuration: '900ms',
                  animationFillMode: 'forwards',
                  animationTimingFunction: 'ease-out',
                }}
              >
                <Svg width={260} height={260}>
                  <Path d={RAYS} stroke={colors.gold} strokeWidth={2} strokeLinecap="round" />
                </Svg>
              </Animated.View>
              <RuneRing size={170} color={colors.gold}>
                <Text style={styles.level}>{level}</Text>
              </RuneRing>
            </View>
            <Flourish color={colors.gold} width={200} />
            <Text style={styles.body}>
              Rank {rank.rank}, {rank.title}
            </Text>
            <Text style={styles.hint}>{trial ? `Rank trial open: ${trial.task.toLowerCase()} to reach Rank ${trial.to}.` : 'Every quest you clear makes your stats grow.'}</Text>
            <Text style={styles.tap}>Tap to continue</Text>
          </Panel>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(4,2,10,0.9)', alignItems: 'center', justifyContent: 'center', padding: space.xl },
  title: { fontFamily: fonts.displayHeavy, color: colors.gold, fontSize: 30, letterSpacing: 4, textAlign: 'center', textTransform: 'uppercase' },
  burstWrap: { height: 260, alignItems: 'center', justifyContent: 'center' },
  level: { fontFamily: fonts.displayHeavy, color: colors.text, fontSize: 64, textShadowColor: colors.gold, textShadowRadius: 16, textShadowOffset: { width: 0, height: 0 } },
  body: { fontFamily: fonts.display, color: colors.text, fontSize: 17, letterSpacing: 1, textAlign: 'center', marginTop: space.md },
  hint: { color: colors.textDim, fontSize: 14, marginTop: 6, textAlign: 'center' },
  tap: { fontFamily: fonts.displayRegular, color: colors.muted, fontSize: 12, letterSpacing: 1.5, textAlign: 'center', marginTop: space.lg, textTransform: 'uppercase' },
});
