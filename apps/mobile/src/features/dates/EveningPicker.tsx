import React from 'react';
import { View } from 'react-native';
import { Button, Chip, Text, useTheme } from '../../design';
import { formatDay, MAX_EVENINGS } from './dateUtils';

interface Props {
  days: string[];
  selected: string[];
  overlap: string[];
  dirty: boolean;
  busy: boolean;
  onToggle: (day: string) => void;
  onSave: () => void;
}

/** Up to 7 free evenings in the next two weeks; the ones you share are marked. */
export function EveningPicker({ days, selected, overlap, dirty, busy, onToggle, onSave }: Props) {
  const { space } = useTheme();
  const full = selected.length >= MAX_EVENINGS;
  return (
    <View>
      <Text variant="headline" accessibilityRole="header">
        When are you free?
      </Text>
      <Text variant="callout" color="textSecondary" style={{ marginTop: space.xxs }}>
        {`Pick up to ${MAX_EVENINGS} evenings. They only see the evenings you both picked.`}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.sm }}>
        {days.map((day) => {
          const isSelected = selected.includes(day);
          const shared = overlap.includes(day);
          const label = shared ? `${formatDay(day)} · both free` : formatDay(day);
          return (
            <Chip
              key={day}
              label={label}
              selected={isSelected}
              disabled={!isSelected && full}
              onPress={() => onToggle(day)}
              testID={`evening-${day}`}
            />
          );
        })}
      </View>
      <Button
        label="Save my evenings"
        onPress={onSave}
        loading={busy}
        disabled={!dirty || selected.length === 0}
        style={{ marginTop: space.md }}
      />
    </View>
  );
}
