// design: tokens-only
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Chip, Text, minTouchTarget, useTheme } from '../../../design';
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
export function ChoiceField({ field, values, selected, onChange }: Readonly<Props>) {
  const { space } = useTheme();
  const title = fieldLabel(field);
  return (
    <View style={{ marginBottom: space.lg }}>
      {/* Fixed row height: the chips do not jump when "Clear" appears after the first pick. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: minTouchTarget,
        }}
      >
        <Text variant="label" color="textSecondary" accessibilityRole="header">
          {title}
        </Text>
        {selected !== null ? (
          <Button
            label={t('detailsEdit.clear')}
            accessibilityLabel={t('detailsEdit.clear.a11y', { field: title })}
            variant="quiet"
            size="sm"
            style={styles.inlineLink}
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
export function ChipGroup({ field, values, selected, onSelect }: Readonly<GroupProps>) {
  const { space } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        columnGap: space.xs,
        rowGap: space.sm,
        marginTop: space.xs,
      }}
    >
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

const styles = StyleSheet.create({
  // Flush with the right content edge, like the label on the left.
  inlineLink: { paddingHorizontal: 0 },
});
