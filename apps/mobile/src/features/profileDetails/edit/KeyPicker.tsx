// design: tokens-only
import React from 'react';
import { View } from 'react-native';
import { Chip, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { PickerCount } from './PickerCount';

interface Props {
  keys: readonly string[];
  /** The label of a key (a key this build does not know gets a humanized fallback). */
  label: (key: string) => string;
  selected: readonly string[];
  max: number;
  onToggle: (key: string) => void;
}

/** A short fixed list of keys (qualities I value, causes): chips, extra picks disabled at the limit. */
export function KeyPicker({ keys, label, selected, max, onToggle }: Props) {
  const { space } = useTheme();
  const full = selected.length >= max;
  // A stored key the current list does not know still counts toward the limit: keep it removable.
  const shown = [...keys, ...selected.filter((key) => !keys.includes(key))];
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm }}>
        {shown.map((key) => {
          const isSelected = selected.includes(key);
          const disabled = full && !isSelected;
          return (
            <Chip
              key={key}
              label={label(key)}
              selected={isSelected}
              disabled={disabled}
              accessibilityHint={disabled ? t('detailsEdit.limit.disabledHint') : undefined}
              onPress={() => onToggle(key)}
            />
          );
        })}
      </View>
      <PickerCount count={selected.length} max={max} />
    </View>
  );
}
