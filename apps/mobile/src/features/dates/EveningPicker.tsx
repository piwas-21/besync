import React from 'react';
import { View } from 'react-native';
import { Button, Chip, Text, useTheme } from '../../design';
import { t } from '../../i18n';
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
export function EveningPicker({ days, selected, overlap, dirty, busy, onToggle, onSave }: Readonly<Props>) {
  const { space } = useTheme();
  const full = selected.length >= MAX_EVENINGS;
  return (
    <View>
      <Text variant="headline" accessibilityRole="header">
        {t('dates.evening.title')}
      </Text>
      <Text variant="callout" color="textSecondary" style={{ marginTop: space.xxs }}>
        {t('dates.evening.hint', { max: MAX_EVENINGS })}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm, marginTop: space.sm }}>
        {days.map((day) => {
          const isSelected = selected.includes(day);
          const shared = overlap.includes(day);
          const label = shared ? t('dates.evening.bothFree', { day: formatDay(day) }) : formatDay(day);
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
        label={t('dates.evening.save')}
        onPress={onSave}
        loading={busy}
        disabled={!dirty || selected.length === 0}
        style={{ marginTop: space.md }}
      />
    </View>
  );
}
