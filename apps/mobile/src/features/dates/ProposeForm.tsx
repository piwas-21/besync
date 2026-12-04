import React, { useState } from 'react';
import { TextInput, View } from 'react-native';
import type { ProposeDatePlan } from '../../api/datePlan';
import { Button, Chip, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { minTouchTarget } from '../../design/tokens/layout';
import { formatDay, TIME_SLOTS } from './dateUtils';

const PLACE_MAX = 120;

interface Props {
  overlap: string[];
  otherName: string;
  busy: boolean;
  onPropose: (input: ProposeDatePlan) => void;
}

/** Pick a shared evening, a time and a place, then suggest it. */
export function ProposeForm({ overlap, otherName, busy, onPropose }: Readonly<Props>) {
  const { colors, space, radius, type } = useTheme();
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [place, setPlace] = useState('');

  if (overlap.length === 0) {
    return (
      <Text variant="callout" color="textSecondary" testID="no-overlap">
        {t('dates.propose.noOverlap', { name: otherName })}
      </Text>
    );
  }

  const chosenDate = date && overlap.includes(date) ? date : null;
  const ready = !!chosenDate && !!time && place.trim().length > 0;

  return (
    <View>
      <Text variant="headline" accessibilityRole="header">
        {t('dates.propose.bothFree')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm, marginTop: space.xs }}>
        {overlap.map((day) => (
          <Chip key={day} label={formatDay(day)} selected={day === chosenDate} onPress={() => setDate(day)} testID={`overlap-${day}`} />
        ))}
      </View>
      <Text variant="label" color="textSecondary" style={{ marginTop: space.md }}>
        {t('dates.propose.time')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm, marginTop: space.xs }}>
        {TIME_SLOTS.map((slot) => (
          <Chip key={slot} label={slot} selected={slot === time} onPress={() => setTime(slot)} />
        ))}
      </View>
      <Text variant="label" color="textSecondary" style={{ marginTop: space.md }}>
        {t('dates.propose.place')}
      </Text>
      <TextInput
        accessibilityLabel={t('dates.propose.place')}
        value={place}
        onChangeText={setPlace}
        maxLength={PLACE_MAX}
        placeholder={t('dates.propose.placeholder')}
        placeholderTextColor={colors.textMuted}
        style={{
          marginTop: space.xs,
          minHeight: minTouchTarget,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radius.md,
          paddingHorizontal: space.md,
          color: colors.text,
          backgroundColor: colors.surface,
          fontSize: type.body.fontSize,
        }}
      />
      <Button
        label={t('dates.propose.submit')}
        haptic="commit"
        loading={busy}
        disabled={!ready}
        onPress={() => {
          if (chosenDate && time) onPropose({ date: chosenDate, time, place: place.trim() });
        }}
        style={{ marginTop: space.md }}
      />
    </View>
  );
}
