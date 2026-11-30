import React from 'react';
import { View } from 'react-native';
import { Chip, Switch, Text, minTouchTarget, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { LIST_LIMITS } from './storage';
import type { ListKey } from './types';

interface SectionProps {
  title: string;
  fromVault?: boolean;
  children: React.ReactNode;
}

/** A filter block headed by its question. */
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
}

/** A labelled on/off row (flexible filters, verified only). */
export function SwitchRow({ label, hint, value, onChange, testID }: SwitchRowProps) {
  const { space } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: minTouchTarget, marginTop: space.xs }}>
      <View style={{ flex: 1, paddingRight: space.sm }}>
        <Text variant="callout">{label}</Text>
      </View>
      <Switch
        testID={testID}
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityHint={hint}
        value={value}
        onValueChange={onChange}
      />
    </View>
  );
}
