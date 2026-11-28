import React from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { Chip, PressableScale, Text, useTheme } from '../../design';
import { minTouchTarget } from '../../design/tokens/layout';

/** A block on the dark Vault ground (the Vault keeps its own look in both schemes). */
export function VaultSection({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  const { colors, space, radius } = useTheme();
  return (
    <View style={{ backgroundColor: colors.vaultSurface, borderRadius: radius.lg, padding: space.lg, marginBottom: space.lg }}>
      <Text variant="headline" color="vaultText" accessibilityRole="header">
        {title}
      </Text>
      {hint ? (
        <Text variant="callout" color="vaultMuted" style={{ marginTop: space.xxs }}>
          {hint}
        </Text>
      ) : null}
      <View style={{ marginTop: space.sm }}>{children}</View>
    </View>
  );
}

interface SliderRowProps {
  label: string;
  value: number;
  unit?: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

export function VaultSliderRow({ label, value, unit = '', min, max, step, onChange }: SliderRowProps) {
  const { colors, space } = useTheme();
  return (
    <View style={{ marginBottom: space.sm }}>
      <Text variant="callout" color="vaultMuted">
        {`${label}: `}
        <Text variant="callout" color="seal">{`${value}${unit}`}</Text>
      </Text>
      <Slider
        accessibilityLabel={label}
        style={styles.slider}
        minimumValue={min}
        maximumValue={max}
        step={step}
        value={value}
        onValueChange={(v: number) => onChange(Math.round(v))}
        minimumTrackTintColor={colors.seal}
        maximumTrackTintColor={colors.vaultMuted}
        thumbTintColor={colors.seal}
      />
    </View>
  );
}

export function VaultGoalChips({ goals, selected, onToggle }: { goals: readonly { id: string; label: string }[]; selected: readonly string[]; onToggle: (id: string) => void }) {
  const { space } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
      {goals.map((goal) => (
        <Chip key={goal.id} label={goal.label} selected={selected.includes(goal.id)} onPress={() => onToggle(goal.id)} />
      ))}
    </View>
  );
}

interface SwitchRowProps {
  label: string;
  hint: string;
  a11yLabel: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

export function VaultSwitchRow({ label, hint, a11yLabel, value, onChange }: SwitchRowProps) {
  const { colors, space } = useTheme();
  return (
    <View style={[styles.switchRow, { paddingVertical: space.sm, borderBottomColor: colors.vault }]}>
      <View style={{ flex: 1, marginRight: space.md }}>
        <Text variant="body" color="vaultText">
          {label}
        </Text>
        <Text variant="caption" color="vaultMuted" style={{ marginTop: space.xxs / 2 }}>
          {hint}
        </Text>
      </View>
      <Switch
        accessibilityRole="switch"
        accessibilityLabel={a11yLabel}
        accessibilityState={{ checked: value }}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.vaultMuted, true: colors.seal }}
        thumbColor={colors.vaultText}
        ios_backgroundColor={colors.vaultMuted}
      />
    </View>
  );
}

/** A text action in the Vault's seal colour (the design Button is made for the light ground). */
export function VaultLink({ label, onPress }: { label: string; onPress: () => void }) {
  const { space } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ minHeight: minTouchTarget, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md }}
    >
      <Text variant="headline" color="seal" style={styles.underline}>
        {label}
      </Text>
    </PressableScale>
  );
}

const SLIDER_HEIGHT = 40;

const styles = StyleSheet.create({
  slider: { width: '100%', height: SLIDER_HEIGHT },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth },
  underline: { textDecorationLine: 'underline' },
});
