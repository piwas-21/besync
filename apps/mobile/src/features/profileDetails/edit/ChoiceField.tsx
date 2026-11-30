// design: tokens-only
import React from 'react';
import { View } from 'react-native';
import { Button, Chip, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { fieldLabel, optionLabel } from '../labels';
import type { EnumField, SensitiveField } from '../types';

interface Props {
  field: EnumField;
  values: readonly string[];
  selected: string | null;
  onChange: (value: string | null) => void;
}

/** One title and a row of chips for a single-choice field, with a way to clear the answer. */
export function ChoiceField({ field, values, selected, onChange }: Props) {
  const { space } = useTheme();
  const title = fieldLabel(field);
  return (
    <View style={{ marginBottom: space.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="label" color="textSecondary" accessibilityRole="header">
          {title}
        </Text>
        {selected !== null ? (
          <Button
            label={t('detailsEdit.clear')}
            accessibilityLabel={t('detailsEdit.clear.a11y', { field: title })}
            variant="quiet"
            size="sm"
            onPress={() => onChange(null)}
          />
        ) : null}
      </View>
      <ChipGroup field={field} values={values} selected={selected} onSelect={onChange} />
    </View>
  );
}

interface GroupProps {
  field: EnumField | SensitiveField;
  values: readonly string[];
  selected: string | null;
  onSelect: (value: string) => void;
}

/** The chips of a single choice. A value this build has no label for still shows (fallback label). */
export function ChipGroup({ field, values, selected, onSelect }: GroupProps) {
  const { space } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm, marginTop: space.xs }}>
      {values.map((value) => (
        <Chip
          key={value}
          label={optionLabel(field, value)}
          selected={selected === value}
          onPress={() => onSelect(value)}
        />
      ))}
    </View>
  );
}
