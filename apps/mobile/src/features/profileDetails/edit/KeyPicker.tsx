// design: tokens-only
import React from 'react';
import { View } from 'react-native';
import { Chip, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { dropUnknownKeys } from './detailsForm';
import { PickerCount } from './PickerCount';

interface Props {
  keys: readonly string[];
  /** The label of a key. */
  label: (key: string) => string;
  selected: readonly string[];
  max: number;
  onToggle: (key: string) => void;
}

/**
 * A short fixed list of keys (qualities I value, causes): chips, extra picks disabled at the limit.
 * A stored key the server no longer knows is not shown, not counted and not selected: the server
 * answers 400 for it, so the sheet drops it from the draft (see `dropUnknownKeys`).
 */
export function KeyPicker({ keys, label, selected: stored, max, onToggle }: Readonly<Props>) {
  const { space } = useTheme();
  const selected = dropUnknownKeys(stored, keys);
  const full = selected.length >= max;
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm }}>
        {keys.map((key) => {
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
