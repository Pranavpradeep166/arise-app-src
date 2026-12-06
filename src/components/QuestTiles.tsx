// Quest categories as big glowing tiles at the top of the Quests screen: an icon, a name and a progress
// bar for each. Tapping one jumps to that section. The icons are drawn here in code.
import { useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { colors, fonts, space, type } from '../lib/theme';
import { NeonPath, PressScale, chamfer } from './ui';

export type TileIcon = 'strength' | 'mind' | 'discipline' | 'fuel' | 'emergency';

export type Tile = {
  key: string;
  icon: TileIcon;
  label: string;
  done: number;
  total: number;
  note?: string;
  accent: string;
  wide?: boolean;
};

const W = '#F4EEFF';

/** Original line-and-fill icons on a 48 × 48 grid. */
export function CategoryIcon({ icon, size = 52, color = W }: { icon: TileIcon; size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      {icon === 'strength' ? (
        // Kettlebell with a lightning notch.
        <G>
          <Path d="M16,17 C16,8 32,8 32,17" stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" />
          <Path d="M24,15 C34,15 40,22 40,30 C40,38 34,43 24,43 C14,43 8,38 8,30 C8,22 14,15 24,15 Z" fill={color} />
          <Path d="M26,21 L20,31 L25,31 L22,38 L29,27 L24,27 Z" fill={colors.bg} />
        </G>
      ) : icon === 'mind' ? (
        // Open book with a four-point star rising from it.
        <G>
          <Path d="M24,22 C19,19 12,18 5,19 L5,40 C12,39 19,40 24,43 Z" fill={color} />
          <Path d="M24,22 C29,19 36,18 43,19 L43,40 C36,39 29,40 24,43 Z" fill={color} opacity={0.75} />
          <Path d="M24,3 L26,11 L33,13 L26,15 L24,22 L22,15 L15,13 L22,11 Z" fill={color} />
        </G>
      ) : icon === 'discipline' ? (
        // Upright sword through a ring.
        <G>
          <Circle cx={24} cy={26} r={13} stroke={color} strokeWidth={3} fill="none" />
          <Path d="M22,4 L26,4 L26,32 L24,36 L22,32 Z" fill={color} />
          <Rect x={15} y={31} width={18} height={4} rx={1.5} fill={color} />
          <Rect x={22} y={35} width={4} height={7} fill={color} />
          <Circle cx={24} cy={44} r={2.5} fill={color} />
        </G>
      ) : icon === 'fuel' ? (
        // Potion flask with a leaf.
        <G>
          <Rect x={19} y={4} width={10} height={5} rx={1.5} fill={color} />
          <Path d="M20,9 L28,9 L28,17 C36,20 40,26 40,32 C40,40 33,44 24,44 C15,44 8,40 8,32 C8,26 12,20 20,17 Z" fill={color} />
          <Path d="M13,31 C18,28 30,34 35,31 C35,37 30,40 24,40 C18,40 13,37 13,31 Z" fill={colors.bg} opacity={0.55} />
          <Path d="M30,6 C37,2 43,5 43,11 C37,12 33,10 30,6 Z" fill={color} />
        </G>
      ) : (
        // Warning crest: a diamond with an exclamation mark and rays.
        <G>
          <Path d="M24,6 L42,24 L24,42 L6,24 Z" fill={color} />
          <Rect x={22} y={14} width={4} height={14} rx={2} fill={colors.bg} />
          <Circle cx={24} cy={33} r={2.6} fill={colors.bg} />
          <Path d="M24,0 L24,3 M48,24 L45,24 M24,48 L24,45 M0,24 L3,24" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
        </G>
      )}
    </Svg>
  );
}

function TileCard({ tile, onPress }: { tile: Tile; onPress: () => void }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const full = tile.total > 0 && tile.done >= tile.total;
  const accent = full ? colors.gold : tile.accent;
  return (
    <View style={tile.wide ? styles.wide : styles.half}>
      <PressScale
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${tile.label}. ${tile.total ? `${tile.done} of ${tile.total} done` : (tile.note ?? '')}. Jump to section`}
        style={styles.tileWrap}
      >
        <View onLayout={onLayout} style={[styles.tile, tile.wide && styles.tileWide]}>
          {size.w > 0 ? (
            <Svg width={size.w} height={size.h} style={StyleSheet.absoluteFill}>
              {/* Solid base so the background art never shows through, then a soft tint of the accent. */}
              <Path d={chamfer(size.w, size.h, 12, 1.5)} fill={colors.bgRaised} fillOpacity={0.96} />
              <NeonPath d={chamfer(size.w, size.h, 12, 1.5)} color={accent} fill={`${accent}12`} width={1.3} />
            </Svg>
          ) : null}
          <View style={tile.wide ? styles.tileTop : styles.tileCol}>
            <CategoryIcon icon={tile.icon} size={tile.wide ? 50 : 42} color={full ? colors.gold : W} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: full ? colors.gold : colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {tile.label}
              </Text>
              <Text style={styles.count}>{tile.total ? `${tile.done}/${tile.total}` : tile.note}</Text>
            </View>
          </View>
          {tile.wide ? null : (
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${tile.total ? Math.max(0, Math.min(1, tile.done / tile.total)) * 100 : 0}%`, backgroundColor: accent }]} />
            </View>
          )}
        </View>
      </PressScale>
    </View>
  );
}

export function QuestTiles({ tiles, onJump }: { tiles: Tile[]; onJump: (key: string) => void }) {
  return (
    <View style={styles.grid}>
      {tiles.map((t) => (
        <TileCard key={t.key} tile={t} onPress={() => onJump(t.key)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: space.md,
    marginTop: space.xl,
  },
  tileWrap: { width: '100%' },
  half: { width: '48.5%' },
  wide: { width: '100%' },
  tile: { height: 132, padding: space.md, justifyContent: 'space-between' },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  tileWide: { height: 84, justifyContent: 'center' },
  tileTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tileCol: { gap: space.sm },
  label: {
    fontFamily: fonts.display,
    fontSize: 14,
    letterSpacing: 0.6,
    lineHeight: 18,
  },
  count: {
    ...type.sub,
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
    ...type.num,
  },
});
