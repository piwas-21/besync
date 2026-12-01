import React from 'react';
import { View } from 'react-native';
import { Chip, Switch, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { LIST_LIMITS } from './storage';
import type { ListKey } from './types';

interface SectionProps {
  title: string;
  fromVault?: boolean;
  children: React.ReactNode;
}

/** A section of the screen ("Basics", "Preferences"): a small header over its content. */
export function Section({ title, fromVault = false, children }: SectionProps) {
  const { space } = useTheme();
  return (
    <View style={{ marginTop: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <Text variant="headline" accessibilityRole="header" style={{ flexShrink: 1 }}>
          {title}
        </Text>
        {fromVault ? (
          <Text variant="caption" color="textSecondary" testID="filter-vault-marker">
            {t('discover.filters.vault')}
          </Text>
        ) : null}
      </View>
      <View style={{ marginTop: space.xs }}>{children}</View>
    </View>
  );
}

interface ChipGroupProps {
  group: ListKey;
  values: readonly string[];
  selected: readonly string[];
  label: (value: string) => string;
  onToggle: (value: string) => void;
}

export function ChipGroup({ group, values, selected, label, onToggle }: ChipGroupProps) {
  const { space } = useTheme();
  const full = selected.length >= LIST_LIMITS[group];
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm }}>
        {values.map((value) => (
          <Chip
            key={value}
            label={label(value)}
            selected={selected.includes(value)}
            disabled={!selected.includes(value) && full}
            onPress={() => onToggle(value)}
            testID={`filter-chip-${group}-${value}`}
          />
        ))}
      </View>
      {full && LIST_LIMITS[group] < values.length ? (
        <Text variant="caption" color="textSecondary" style={{ marginTop: space.xs }} testID={`filter-limit-${group}`}>
          {t('discover.filters.limit', { max: LIST_LIMITS[group] })}
        </Text>
      ) : null}
    </View>
  );
}

interface SwitchRowProps {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  testID: string;
  disabled?: boolean;
}

/** A labelled on/off row (dealbreaker, verified only, show others if I run out). */
export function SwitchRow({ label, hint, value, onChange, testID, disabled = false }: SwitchRowProps) {
  const { space } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, gap: space.md }}>
      <View style={{ flex: 1 }}>
        <Text variant="body">{label}</Text>
      </View>
      <Switch
        testID={testID}
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityHint={hint}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
      />
    </View>
  );
}
