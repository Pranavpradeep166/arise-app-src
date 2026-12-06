import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, G, Image as SvgImage, LinearGradient, Mask, Path, Rect, Stop } from 'react-native-svg';
import { Avatar, Embers, Radar } from '../components/art';
import { Bar, Flourish, NeonPath, Panel, PressScale } from '../components/ui';
import { Achievement, achievements } from '../lib/achievements';
import { weekStart } from '../lib/checkin';
import { jobClass } from '../lib/feats';
import { STATS, STAT_LABEL, addDays, parseDay, rankInfo, statValue } from '../lib/game';
import { required } from '../lib/quests';
import { useStore, useTodayPlan, useWeekPlan } from '../lib/store';
import { colors, fonts, glow, space, type } from '../lib/theme';

const STAT_COLOR = { STR: colors.danger, AGI: colors.success, VIT: colors.azure, DIS: colors.violet, INT: colors.arcane } as const;
const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

const WALLPAPER = require('../../assets/wallpaper.jpg');

/**
 * The throne-room wallpaper behind the hero. A dark scrim keeps the name and level readable,
 * and a mask fades the art out at the bottom so it melts into the page backdrop with no edge.
 */
function HeroArt() {
  return (
    <View style={styles.art} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="heroFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#fff" stopOpacity={1} />
            <Stop offset="0.6" stopColor="#fff" stopOpacity={0.85} />
            <Stop offset="1" stopColor="#fff" stopOpacity={0} />
          </LinearGradient>
          <Mask id="heroMask" x="0" y="0" width="100%" height="100%">
            <Rect width="100%" height="100%" fill="url(#heroFade)" />
          </Mask>
        </Defs>
        <G mask="url(#heroMask)">
          <SvgImage href={WALLPAPER} width="100%" height="100%" preserveAspectRatio="xMidYMin slice" opacity={0.6} />
          <Rect width="100%" height="100%" fill={colors.bg} opacity={0.5} />
        </G>
      </Svg>
    </View>
  );
}

/** ISO week number, for the W-49 style labels on the streak calendar. */
function isoWeek(key: string) {
  const d = parseDay(key);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - y0.getTime()) / 86_400_000 + 1) / 7);
}

export function Dashboard({ onOpenQuests }: { onOpenQuests: () => void }) {
  const s = useStore();
  const plan = useTodayPlan();
  const week = useWeekPlan();
  if (!s.profile || !plan) return null;

  const rank = rankInfo(s.rank.earned);
  const job = jobClass(s.statXp, s.level.level);
  const done = new Set(s.done[s.today] ?? []);
  const must = required(plan.quests); // Mind quests are a bonus and don't count toward the day
  const completed = must.filter((q) => done.has(q.id)).length;
  const next = must.filter((q) => !done.has(q.id)).slice(0, 3);
  const maxStat = Math.max(...STATS.map((k) => statValue(s.statXp[k])), 20);
  const list = achievements({ xp: s.xp, cleared: s.cleared, done: s.done, weights: s.weights, feel: s.adaptive.feel });
  const unlocked = list.filter((a) => a.unlocked).length;

  // Four weeks, Monday-first, ending with this week.
  const thisMonday = weekStart(s.today);
  const weeks = [-21, -14, -7, 0].map((o) => addDays(thisMonday, o));
  const cleared = new Set(s.cleared);

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <HeroArt />
      <View style={styles.topRow}>
        <Text style={styles.date}>{parseDay(s.today).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
        <Pressable
          onPress={s.toggleMute}
          hitSlop={10}
          style={styles.mute}
          accessibilityRole="switch"
          accessibilityLabel="Sounds"
          accessibilityState={{ checked: !s.muted }}
        >
          <Svg width={22} height={22} viewBox="0 0 24 24">
            <Path d="M4,9 H8 L13,5 V19 L8,15 H4 Z" stroke={colors.textDim} strokeWidth={1.6} fill="none" strokeLinejoin="round" />
            {s.muted ? (
              <Path d="M16,9 L21,15 M21,9 L16,15" stroke={colors.textDim} strokeWidth={1.6} strokeLinecap="round" />
            ) : (
              <Path d="M16,9 Q18,12 16,15 M18.5,6.5 Q22,12 18.5,17.5" stroke={colors.primary} strokeWidth={1.6} fill="none" strokeLinecap="round" />
            )}
          </Svg>
        </Pressable>
      </View>

      {/* Hero: the hunter's crest */}
      <View style={styles.hero}>
        <Embers count={12} height={170} />
        <Avatar size={150} rank={rank.rank} />
        <Text style={styles.name} numberOfLines={1}>
          {s.profile.name || 'Hunter'}
        </Text>
        <Text style={styles.rankLine}>
          Rank {rank.rank}, {rank.title}
          {job.name !== 'Novice' ? `, ${job.name}` : ''}
        </Text>
        {s.title ? <Text style={styles.titleLine}>{s.title}</Text> : null}
      </View>

      <View style={styles.levelRow}>
        <Text style={styles.levelWord}>Level</Text>
        <Text style={styles.levelNum}>{s.level.level}</Text>
        <View style={{ flex: 1, marginLeft: space.md }}>
          <Bar value={s.level.into / s.level.needed} height={10} />
          <View style={styles.xpRow}>
            <Text style={styles.xpText}>
              {s.level.into} / {s.level.needed} XP
            </Text>
            <Text style={styles.xpText}>{s.streak > 0 ? `${s.streak}-day streak` : 'No streak yet'}</Text>
          </View>
        </View>
      </View>

      <View style={{ marginVertical: space.xl }}>
        <Flourish />
      </View>

      <Panel title="Attributes">
        <View style={{ alignItems: 'center' }}>
          <Radar
            size={250}
            axes={STATS.map((k) => ({ label: k, value: statValue(s.statXp[k]) / (maxStat * 1.1), color: STAT_COLOR[k] }))}
          />
        </View>
        <View style={styles.statRow}>
          {STATS.map((k) => (
            <View key={k} style={styles.statCell} accessible accessibilityLabel={`${STAT_LABEL[k]} ${statValue(s.statXp[k])}`}>
              <Text style={[styles.statNum, { color: STAT_COLOR[k] }]}>{statValue(s.statXp[k])}</Text>
              <Text style={styles.statName}>{STAT_LABEL[k]}</Text>
            </View>
          ))}
        </View>
      </Panel>

      <Panel title="Today's Quests" style={{ marginTop: space.xl }}>
        <View style={styles.todayHead}>
          <View style={{ flex: 1 }}>
            <Text style={styles.dayName}>{plan.dayName}</Text>
            <Text style={styles.daySub}>{plan.subtitle}</Text>
          </View>
          <Text style={styles.count} accessibilityLabel={`${completed} of ${must.length} done`}>
            {completed}
            <Text style={styles.countOf}>/{must.length}</Text>
          </Text>
        </View>
        <View style={{ marginTop: space.md }}>
          <Bar value={completed / must.length} color={completed === must.length ? colors.gold : colors.primary} />
        </View>
        {next.length ? (
          <View style={{ marginTop: space.md }}>
            {next.map((q) => (
              <View key={q.id} style={styles.nextRow}>
                <Svg width={14} height={14} viewBox="0 0 14 14">
                  <Path d="M7,1 L13,7 L7,13 L1,7 Z" stroke={colors.primary} strokeWidth={1.3} fill="none" />
                </Svg>
                <Text style={styles.nextTitle} numberOfLines={1}>
                  {q.title}
                </Text>
                <Text style={styles.nextXp}>+{q.xp}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={[styles.daySub, { marginTop: space.md, color: colors.gold }]}>Every quest cleared. The System is satisfied.</Text>
        )}
        {!plan.isTraining && week?.next ? (
          <Text style={styles.nextSession}>
            Next session: {week.next.plan.dayName},{' '}
            {parseDay(week.next.key).toLocaleDateString(undefined, { weekday: 'long' })}
          </Text>
        ) : null}
        <View style={styles.links}>
          <PressScale onPress={onOpenQuests} accessibilityRole="button" style={styles.link}>
            <Text style={styles.linkText}>Open quests</Text>
          </PressScale>
          <PressScale onPress={() => router.push('/plan')} accessibilityRole="button" style={styles.link}>
            <Text style={styles.linkText}>Weekly plan</Text>
          </PressScale>
        </View>
      </Panel>

      <Panel title="Streak" style={{ marginTop: space.xl }}>
        <View style={styles.calHead}>
          <Text style={styles.calLabel} />
          {DAYS.map((d, i) => (
            <Text key={i} style={styles.calDay}>
              {d}
            </Text>
          ))}
        </View>
        {weeks.map((mon) => (
          <View key={mon} style={styles.calRow}>
            <Text style={styles.calLabel}>W{isoWeek(mon)}</Text>
            {DAYS.map((_, i) => {
              const day = addDays(mon, i);
              const isToday = day === s.today;
              const hit = cleared.has(day);
              const future = day > s.today;
              const label = parseDay(day).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
              return (
                <View
                  key={day}
                  accessible
                  accessibilityLabel={`${label}${hit ? ', cleared' : future ? '' : ', not cleared'}${isToday ? ', today' : ''}`}
                  style={[
                    styles.cell,
                    hit && { backgroundColor: `${colors.primary}55`, borderColor: colors.glow, ...glow(colors.primary, 0.7, 8) },
                    isToday && !hit && { borderColor: colors.primary },
                    future && { opacity: 0.35 },
                  ]}
                >
                  {hit ? (
                    <Svg width={14} height={14} viewBox="0 0 14 14">
                      <Path d="M2,7.5 L5.5,11 L12,3.5" stroke={colors.text} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  ) : (
                    <Text style={[styles.cellNum, isToday && { color: colors.text }]}>{parseDay(day).getDate()}</Text>
                  )}
                </View>
              );
            })}
          </View>
        ))}
      </Panel>

      <Panel title="Trophies" style={{ marginTop: space.xl }} padded={false}>
        <Text style={styles.trophyCount}>
          {unlocked} of {list.length} earned
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.shelf}>
          {list.map((a) => (
            <Trophy key={a.id} a={a} />
          ))}
        </ScrollView>
      </Panel>
    </ScrollView>
  );
}

const TIER = { bronze: '#D9A27A', violet: colors.violet, gold: colors.gold } as const;

function Trophy({ a }: { a: Achievement }) {
  const c = a.unlocked ? TIER[a.tier] : colors.borderHi;
  const crest = 'M30,4 L52,16 V34 Q52,50 30,58 Q8,50 8,34 V16 Z';
  return (
    <View style={styles.trophy} accessible accessibilityLabel={`${a.title}. ${a.desc}. ${a.unlocked ? 'Earned' : `Progress ${a.progress}`}`}>
      <View style={{ width: 60, height: 62 }}>
        <Svg width={60} height={62}>
          <NeonPath d={crest} color={c} width={1.3} fill={a.unlocked ? `${c}2A` : colors.bg} />
          {a.unlocked ? (
            <NeonPath d="M30,18 L38,30 L30,44 L22,30 Z" color={colors.text} width={1} fill={`${c}66`} />
          ) : (
            <Path d="M24,31 H36 V42 H24 Z M26.5,31 V27 Q30,22 33.5,27 V31" stroke={colors.muted} strokeWidth={1.4} fill="none" />
          )}
        </Svg>
      </View>
      <Text style={[styles.trophyTitle, !a.unlocked && { color: colors.textDim }]} numberOfLines={1}>
        {a.title}
      </Text>
      <Text style={styles.trophyDesc} numberOfLines={2}>
        {a.unlocked ? a.desc : a.progress}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  titleLine: { fontFamily: fonts.displayRegular, fontSize: 13, letterSpacing: 1, color: colors.gold, marginTop: 4 },
  art: { position: 'absolute', top: 0, left: 0, right: 0, height: 540 },
  scroll: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: 140 },
  topRow: { flexDirection: 'row', alignItems: 'center' },
  date: { ...type.section, color: colors.muted, flex: 1 },
  mute: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },

  hero: { alignItems: 'center', paddingTop: space.xs },
  name: { ...type.display, fontSize: 32, color: colors.text, marginTop: space.sm },
  rankLine: { fontFamily: fonts.displayRegular, fontSize: 14, color: colors.textDim, letterSpacing: 1, marginTop: 2 },

  levelRow: { flexDirection: 'row', alignItems: 'center', marginTop: space.xl },
  levelWord: { fontFamily: fonts.displayRegular, fontSize: 13, color: colors.muted, letterSpacing: 1, marginRight: 6, textTransform: 'uppercase' },
  levelNum: { fontFamily: fonts.displayHeavy, fontSize: 36, color: colors.text, textShadowColor: colors.primary, textShadowRadius: 12, textShadowOffset: { width: 0, height: 0 } },
  xpRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  xpText: { ...type.section, ...type.num, color: colors.muted },

  statRow: { flexDirection: 'row', marginTop: space.sm },
  statCell: { flex: 1, alignItems: 'center' },
  statNum: { fontFamily: fonts.display, fontSize: 24, ...type.num },
  statName: { fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 2 },

  todayHead: { flexDirection: 'row', alignItems: 'flex-start' },
  dayName: { ...type.title, color: colors.text },
  daySub: { ...type.sub, color: colors.textDim, marginTop: 2 },
  count: { fontFamily: fonts.displayHeavy, fontSize: 38, color: colors.text, lineHeight: 44, ...type.num },
  countOf: { fontFamily: fonts.display, fontSize: 18, color: colors.muted },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 34 },
  nextTitle: { ...type.body, fontSize: 15, color: colors.textDim, flex: 1 },
  nextXp: { ...type.section, ...type.num, color: colors.primary, fontWeight: '700' },
  links: { flexDirection: 'row', gap: space.xl, marginTop: space.xs },
  nextSession: { ...type.sub, fontSize: 14, color: colors.gold, marginTop: space.md },
  link: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginTop: space.xs },
  linkText: { fontFamily: fonts.display, fontSize: 14, letterSpacing: 1.2, color: colors.primary, textTransform: 'uppercase' },

  calHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  calRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  calLabel: { width: 40, fontFamily: fonts.displayRegular, fontSize: 11, color: colors.muted },
  calDay: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '700', color: colors.muted },
  cell: {
    flex: 1,
    aspectRatio: 1,
    maxHeight: 40,
    marginHorizontal: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bgRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellNum: { fontSize: 12, fontWeight: '600', color: colors.muted, ...type.num },

  trophyCount: { ...type.section, color: colors.muted, paddingHorizontal: space.lg + 2, paddingTop: space.xl },
  shelf: { paddingHorizontal: space.lg, paddingVertical: space.lg, gap: space.md },
  trophy: { width: 86, alignItems: 'center' },
  trophyTitle: { fontFamily: fonts.display, fontSize: 12, color: colors.text, marginTop: 6, textAlign: 'center' },
  trophyDesc: { fontSize: 11, color: colors.muted, textAlign: 'center', marginTop: 2, lineHeight: 14 },
});
