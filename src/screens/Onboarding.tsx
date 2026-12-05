import { Embers, RuneRing } from '../components/art';
import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Chip, Flourish, Label, Mono, Panel, PressScale } from '../components/ui';
import { Days, Equipment, FOCUS_INFO, Focus, GOAL_INFO, Goal, Sex, bmi, classFor, formatPace, nutritionTargets, suggestedGoal } from '../lib/game';
import { SPLIT_INFO } from '../lib/program';
import { useStore } from '../lib/store';
import { colors, fonts, radius, space } from '../lib/theme';

const ftInToCm = (ft: number, inch: number) => Math.round((ft * 12 + inch) * 2.54);
const cmToFtIn = (cm: number) => {
  const total = Math.round(cm / 2.54);
  return { ft: Math.floor(total / 12), inch: total % 12 };
};

export function Onboarding({ onDone }: { onDone?: () => void }) {
  const s = useStore();
  const p = s.profile;
  const editing = !!p;
  const initFtIn = cmToFtIn(p?.heightCm ?? 188);

  const [name, setName] = useState(p?.name ?? '');
  const [sex, setSex] = useState<Sex>(p?.sex ?? 'male');
  const [age, setAge] = useState(p ? String(p.age) : '');
  const [unit, setUnit] = useState<'ft' | 'cm'>('ft');
  const [ft, setFt] = useState(String(initFtIn.ft));
  const [inch, setInch] = useState(String(initFtIn.inch));
  const [cm, setCm] = useState(p ? String(p.heightCm) : '188');
  const [weight, setWeight] = useState(p ? String(p.weightKg) : '');
  const [equipment, setEquipment] = useState<Equipment>(p?.equipment ?? 'gym');
  const [days, setDays] = useState<Days>(p?.days ?? 4);
  // Until you pick, goal and focus follow a sensible default (goal from BMI, focus from the most common
  // choice for each sex). Once you tap one, it's yours.
  const [goalPick, setGoal] = useState<Goal | null>(p?.goal ?? null);
  const [focusPick, setFocus] = useState<Focus | null>(p?.focus ?? null);

  const heightCm = unit === 'ft' ? ftInToCm(Number(ft) || 0, Number(inch) || 0) : Number(cm) || 0;
  const weightKg = Number(weight.replace(',', '.')) || 0;
  const ageN = Number(age) || 0;
  const valid = heightCm >= 120 && heightCm <= 230 && weightKg >= 30 && weightKg <= 250 && ageN >= 13 && ageN <= 90;

  const goal: Goal = goalPick ?? (valid ? suggestedGoal({ heightCm, weightKg }) : 'muscle');
  const focus: Focus = focusPick ?? (sex === 'female' ? 'lower' : 'upper');
  const draft = { name, sex, age: ageN, heightCm, weightKg, equipment, goal, focus, days };
  const preview = valid ? { ...nutritionTargets({ ...draft, startDate: '' }), bmi: bmi({ heightCm, weightKg }) } : null;

  const fade = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 900, useNativeDriver: true }).start();
  }, [fade]);

  const submit = () => {
    if (!valid) return;
    s.saveProfile({ ...draft, name: name.trim(), weightKg: Math.round(weightKg * 10) / 10 });
    onDone?.();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!editing ? (
          <Animated.View style={[styles.hero, { opacity: fade }]}>
            <Embers count={10} height={220} />
            <RuneRing size={210}>
              <Text style={styles.logo}>Arise</Text>
            </RuneRing>
            <Text style={styles.chosen}>The System has chosen you</Text>
            <Flourish width={200} />
            <Text style={styles.tagline}>You know your potential.</Text>
          </Animated.View>
        ) : (
          <Text style={styles.editTitle} accessibilityRole="header">
            Edit profile
          </Text>
        )}

        <Panel title="Registration">
          <Field label="Hunter name">
            <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={colors.muted} style={styles.input} />
          </Field>

          <Field label="Sex (for calorie math)">
            <View style={styles.row}>
              <Chip label="Male" active={sex === 'male'} onPress={() => setSex('male')} />
              <Chip label="Female" active={sex === 'female'} onPress={() => setSex('female')} />
            </View>
          </Field>

          <Field label="Age">
            <TextInput value={age} onChangeText={setAge} placeholder="e.g. 22" keyboardType="number-pad" placeholderTextColor={colors.muted} style={styles.input} />
          </Field>

          <Field label="Height">
            <View style={[styles.row, { marginBottom: space.sm }]}>
              <Chip label="ft / in" active={unit === 'ft'} onPress={() => setUnit('ft')} />
              <Chip label="cm" active={unit === 'cm'} onPress={() => setUnit('cm')} />
            </View>
            {unit === 'ft' ? (
              <View style={[styles.row, { flexWrap: "nowrap" }]}>
                <UnitInput value={ft} onChange={setFt} unit="ft" grow />
                <UnitInput value={inch} onChange={setInch} unit="in" grow />
              </View>
            ) : (
              <UnitInput value={cm} onChange={setCm} unit="cm" />
            )}
          </Field>

          <Field label="Current weight">
            <UnitInput value={weight} onChange={setWeight} unit="kg" placeholder="e.g. 62" decimal />
          </Field>

        </Panel>

        <Panel title="Your Plan" style={{ marginTop: space.lg }}>
          <Field label="Goal">
            {(Object.keys(GOAL_INFO) as Goal[]).map((g) => (
              <Option key={g} label={GOAL_INFO[g].label} sub={GOAL_INFO[g].sub} active={goal === g} onPress={() => setGoal(g)} />
            ))}
          </Field>

          <Field label="Focus">
            {(Object.keys(FOCUS_INFO) as Focus[]).map((f) => (
              <Option key={f} label={FOCUS_INFO[f].label} sub={FOCUS_INFO[f].sub} active={focus === f} onPress={() => setFocus(f)} />
            ))}
          </Field>

          <Field label="Training days a week">
            <View style={styles.row}>
              {([3, 4, 5, 6] as Days[]).map((d) => (
                <Chip key={d} label={String(d)} active={days === d} onPress={() => setDays(d)} />
              ))}
            </View>
            <Text style={styles.hint}>
              {SPLIT_INFO[days].name}. {SPLIT_INFO[days].about}
            </Text>
          </Field>

          <Field label="Where do you train?">
            <View style={styles.row}>
              <Chip label="Gym" active={equipment === 'gym'} onPress={() => setEquipment('gym')} />
              <Chip label="Home (pull-up bar)" active={equipment === 'home'} onPress={() => setEquipment('home')} />
            </View>
          </Field>
          {editing && p && p.days !== days ? (
            <Text style={[styles.hint, { color: colors.gold }]}>Changing days starts the new split from its first workout today.</Text>
          ) : null}
        </Panel>

        {preview ? (
          <Panel title="System Analysis" style={{ marginTop: space.lg }}>
            <Text style={styles.analysis}>
              Height <Mono style={styles.hl}>{heightCm} cm</Mono> · BMI <Mono style={styles.hl}>{preview.bmi.toFixed(1)}</Mono>
              {preview.bmi < 18.5 ? ' (underweight)' : ''}
            </Text>
            <Text style={styles.analysis}>
              Class assigned: <Mono style={styles.hl}>{classFor({ goal, focus })}</Mono>
            </Text>
            <Text style={styles.analysis}>
              Daily fuel: <Mono style={styles.hl}>{preview.calories.toLocaleString()} kcal</Mono> · <Mono style={styles.hl}>{preview.proteinG} g protein</Mono>
            </Text>
            <Text style={styles.analysis}>
              Target pace: <Mono style={styles.hl}>{formatPace(preview.paceKg)}</Mono> a week
            </Text>
            {preview.deficitBlocked ? (
              <Text style={[styles.analysis, { color: colors.gold }]}>
                Your BMI is under 18.5, so the System won’t set a calorie deficit. You’ll eat at maintenance and build strength.
              </Text>
            ) : null}
            <Text style={[styles.analysis, { color: colors.muted }]}>
              Program: {SPLIT_INFO[days].name} at the {equipment === 'gym' ? 'gym' : 'home'}, {7 - days} rest day{7 - days === 1 ? '' : 's'}.
              {goal === 'fatloss' || goal === 'recomp' ? ' Daily steps added to help the deficit.' : ''}
            </Text>
          </Panel>
        ) : null}

        <View style={{ marginTop: space.xl }}>
          <Button title={editing ? 'SAVE' : 'AWAKEN'} onPress={submit} disabled={!valid} />
        </View>
        {!editing ? (
          <Pressable onPress={() => router.push('/backup')} style={styles.restore} accessibilityRole="button">
            <Text style={styles.restoreText}>Restore from a backup</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Option({ label, sub, active, onPress }: { label: string; sub: string; active: boolean; onPress: () => void }) {
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${label}. ${sub}`}
      style={[styles.option, active ? { borderColor: colors.primary, backgroundColor: `${colors.primary}26` } : {}]}
    >
      <View style={[styles.radio, active && { borderColor: colors.primary }]}>{active ? <View style={styles.radioDot} /> : null}</View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.optionLabel, active && { color: colors.text }]}>{label}</Text>
        <Text style={styles.optionSub}>{sub}</Text>
      </View>
    </PressScale>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: space.lg }}>
      <Label style={{ marginBottom: space.sm }}>{label}</Label>
      {children}
    </View>
  );
}

function UnitInput({ value, onChange, unit, placeholder, decimal, grow }: { value: string; onChange: (v: string) => void; unit: string; placeholder?: string; decimal?: boolean; grow?: boolean }) {
  return (
    <View style={[styles.input, styles.unitWrap, grow && { flex: 1 }]}>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
        style={styles.unitInput}
      />
      <Label>{unit}</Label>
    </View>
  );
}

const styles = StyleSheet.create({
  restore: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: space.sm },
  restoreText: { fontSize: 15, fontWeight: '600', color: colors.textDim },
  scroll: { paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: 80 },
  hero: { alignItems: 'center', paddingTop: space.xxl, paddingBottom: space.xxl },
  logo: {
    fontFamily: fonts.displayHeavy,
    color: colors.text,
    fontSize: 34,
    letterSpacing: 3,
    textTransform: 'uppercase',
    textShadowColor: colors.primary,
    textShadowRadius: 18,
    textShadowOffset: { width: 0, height: 0 },
  },
  chosen: { fontFamily: fonts.display, color: colors.glow, fontSize: 15, letterSpacing: 1.5, marginTop: space.lg, marginBottom: space.sm },
  tagline: { color: colors.textDim, fontSize: 16, marginTop: space.sm, fontStyle: 'italic' },
  editTitle: { fontFamily: fonts.display, color: colors.text, fontSize: 28, marginVertical: space.lg },
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  input: {
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: space.md,
    fontSize: 16,
  },
  unitWrap: { flexDirection: 'row', alignItems: 'center' },
  unitInput: { flex: 1, color: colors.text, fontSize: 16, height: '100%' },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: space.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.md,
    paddingVertical: 10,
    marginBottom: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  optionLabel: { color: colors.textDim, fontSize: 16, fontWeight: '600' },
  optionSub: { color: colors.muted, fontSize: 13, marginTop: 2 },
  analysis: { color: colors.textDim, fontSize: 14, lineHeight: 22 },
  hl: { color: colors.text, fontWeight: '700', fontSize: 13 },
});
