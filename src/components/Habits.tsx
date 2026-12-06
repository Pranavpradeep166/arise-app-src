// Daily Habits on the Quests screen: one tap per habit, small XP, a streak for each, and an editor to add,
// rename or remove habits. Separate from quests, so a missed habit never breaks the quest streak.
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ALL_HABITS_BONUS, HABIT_GROUPS, HABIT_STAT, HABIT_XP, Habit, HabitGroup, habitStreak } from '../lib/habits';
import { sfx } from '../lib/sfx';
import { useStore } from '../lib/store';
import { colors, fonts, space, type } from '../lib/theme';
import { FlameIcon } from './Motivation';
import { Chip, Group, NeonPath, PressScale } from './ui';

const ACCENT = colors.gold;

export function DailyHabits() {
  const s = useStore();
  const [editing, setEditing] = useState(false);
  const ticked = new Set(s.habitLog[s.today] ?? []);
  const doneCount = s.habits.filter((h) => ticked.has(h.id)).length;
  const all = s.habits.length > 0 && doneCount === s.habits.length;

  const toggle = (h: Habit) => {
    if (!ticked.has(h.id)) {
      sfx.play('complete');
      if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    s.toggleHabit(h.id);
  };

  return (
    <View style={{ marginTop: space.xl }}>
      <View style={styles.head}>
        <Svg width={12} height={12} viewBox="0 0 12 12">
          <Path d="M6,0 L12,6 L6,12 L0,6 Z" fill={ACCENT} />
        </Svg>
        <Text style={[styles.title, { color: ACCENT }]} accessibilityRole="header">
          Daily Habits
        </Text>
        <Text style={styles.count}>{s.habits.length ? `${doneCount}/${s.habits.length}` : ''}</Text>
        <PressScale onPress={() => setEditing(!editing)} accessibilityRole="button" style={styles.editBtn}>
          <Text style={styles.editText}>{editing ? 'Done' : 'Edit'}</Text>
        </PressScale>
      </View>
      <Text style={[styles.sub, all && { color: ACCENT }]}>
        {all ? `Every habit done today: +${ALL_HABITS_BONUS} XP bonus earned` : `+${HABIT_XP} XP each · tick them all for +${ALL_HABITS_BONUS} XP`}
      </Text>

      {HABIT_GROUPS.map(({ key, title }) => {
        const list = s.habits.filter((h) => h.group === key);
        if (!list.length) return null;
        return (
          <View key={key} style={{ marginTop: space.md }}>
            <Text style={styles.group}>{title}</Text>
            <Group>
              {list.map((h) =>
                editing ? (
                  <EditRow key={h.id} habit={h} onRename={(t) => s.renameHabit(h.id, t)} onRemove={() => s.removeHabit(h.id)} />
                ) : (
                  <HabitRow key={h.id} habit={h} done={ticked.has(h.id)} streak={habitStreak(s.habitLog, h.id, s.today)} onPress={() => toggle(h)} />
                ),
              )}
            </Group>
          </View>
        );
      })}

      {!s.habits.length && !editing ? <Text style={styles.empty}>No habits yet. Tap Edit to add one.</Text> : null}
      {editing ? <AddHabit onAdd={s.addHabit} /> : null}
    </View>
  );
}

function HabitCheck({ done }: { done: boolean }) {
  return (
    <Svg width={26} height={26} viewBox="0 0 30 30">
      <NeonPath d="M15,2 L28,15 L15,28 L2,15 Z" color={done ? ACCENT : colors.borderHi} width={1.4} fill={done ? ACCENT : 'transparent'} />
      {done ? <Path d="M9.5,15.5 L13.5,19.5 L20.5,11" stroke={colors.bg} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
    </Svg>
  );
}

function HabitRow({ habit, done, streak, onPress }: { habit: Habit; done: boolean; streak: number; onPress: () => void }) {
  return (
    <PressScale
      onPress={onPress}
      sound={false}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={habit.title}
      accessibilityHint={`Earns ${HABIT_XP} ${HABIT_STAT[habit.group]} XP${streak ? `. ${streak}-day streak` : ''}`}
      style={styles.row}
    >
      <HabitCheck done={done} />
      <Text style={[styles.rowTitle, done && styles.rowDone]}>{habit.title}</Text>
      {streak ? (
        <View style={styles.streak}>
          <FlameIcon streak={streak} size={16} />
          <Text style={styles.streakNum}>{streak}</Text>
        </View>
      ) : null}
      <Text style={[styles.xp, done && { color: ACCENT }]}>+{HABIT_XP}</Text>
    </PressScale>
  );
}

function EditRow({ habit, onRename, onRemove }: { habit: Habit; onRename: (t: string) => void; onRemove: () => void }) {
  const [text, setText] = useState(habit.title);
  return (
    <View style={styles.row}>
      <TextInput
        value={text}
        onChangeText={setText}
        onBlur={() => (text.trim() ? onRename(text) : setText(habit.title))}
        onSubmitEditing={() => text.trim() && onRename(text)}
        maxLength={60}
        returnKeyType="done"
        accessibilityLabel={`Rename ${habit.title}`}
        style={styles.input}
        placeholderTextColor={colors.muted}
      />
      <PressScale onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove ${habit.title}`} style={styles.remove}>
        <Text style={styles.removeText}>Remove</Text>
      </PressScale>
    </View>
  );
}

function AddHabit({ onAdd }: { onAdd: (title: string, group: HabitGroup) => boolean }) {
  const [title, setTitle] = useState('');
  const [group, setGroup] = useState<HabitGroup>('body');
  const add = () => {
    if (onAdd(title, group)) setTitle('');
  };
  return (
    <View style={styles.add}>
      <Text style={styles.group}>Add a habit</Text>
      <TextInput
        value={title}
        onChangeText={setTitle}
        onSubmitEditing={add}
        placeholder="For example: Stretch for 10 minutes"
        placeholderTextColor={colors.muted}
        maxLength={60}
        returnKeyType="done"
        accessibilityLabel="New habit"
        style={[styles.input, styles.addInput]}
      />
      <View style={styles.chips} accessibilityRole="radiogroup">
        {HABIT_GROUPS.map((g) => (
          <Chip key={g.key} label={g.title} active={group === g.key} onPress={() => setGroup(g.key)} />
        ))}
      </View>
      <PressScale onPress={add} disabled={!title.trim()} accessibilityRole="button" style={[styles.addBtn, { opacity: title.trim() ? 1 : 0.4 }]}>
        <Text style={styles.addBtnText}>Add habit</Text>
      </PressScale>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: 4 },
  title: { fontFamily: fonts.display, fontSize: 16, letterSpacing: 1, flex: 1 },
  count: { ...type.section, ...type.num, color: colors.muted },
  editBtn: { minHeight: 44, minWidth: 52, justifyContent: 'center', alignItems: 'flex-end' },
  editText: { fontSize: 14, fontWeight: '700', color: colors.primary },
  sub: { ...type.sub, color: colors.muted, paddingHorizontal: 4, marginTop: -4 },
  group: { fontFamily: fonts.displayRegular, fontSize: 12, letterSpacing: 1.2, color: colors.textDim, marginBottom: space.xs, paddingHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: 10, paddingHorizontal: space.md, minHeight: 52 },
  rowTitle: { ...type.body, color: colors.text, flex: 1 },
  rowDone: { color: colors.muted },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  streakNum: { fontSize: 13, fontWeight: '700', color: colors.textDim, ...type.num },
  xp: { fontFamily: fonts.display, fontSize: 15, color: colors.text, minWidth: 28, textAlign: 'right', ...type.num },
  empty: { ...type.sub, color: colors.muted, marginTop: space.md, paddingHorizontal: 4 },
  input: { flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, color: colors.text, borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: space.md, backgroundColor: colors.bgRaised },
  remove: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  removeText: { fontSize: 14, fontWeight: '600', color: colors.danger },
  add: { marginTop: space.lg },
  addInput: { flex: 0 },
  chips: { flexDirection: 'row', gap: space.sm, marginTop: space.sm, flexWrap: 'wrap' },
  addBtn: { minHeight: 48, marginTop: space.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  addBtnText: { fontSize: 16, fontWeight: '700', color: colors.bg },
});
