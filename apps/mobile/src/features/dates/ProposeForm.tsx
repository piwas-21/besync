import React, { useState } from 'react';
import { TextInput, View } from 'react-native';
import type { ProposeDatePlan } from '../../api/datePlan';
import { Button, Chip, Text, useTheme } from '../../design';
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
export function ProposeForm({ overlap, otherName, busy, onPropose }: Props) {
  const { colors, space, radius, type } = useTheme();
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [place, setPlace] = useState('');

  if (overlap.length === 0) {
    return (
      <Text variant="callout" color="textSecondary" testID="no-overlap">
        {`No shared evening yet. When ${otherName} picks evenings too, the ones you share show up here.`}
      </Text>
    );
  }

  const chosenDate = date && overlap.includes(date) ? date : null;
  const ready = !!chosenDate && !!time && place.trim().length > 0;

  return (
    <View>
      <Text variant="headline" accessibilityRole="header">
        You are both free
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.xs }}>
        {overlap.map((day) => (
          <Chip key={day} label={formatDay(day)} selected={day === chosenDate} onPress={() => setDate(day)} testID={`overlap-${day}`} />
        ))}
      </View>
      <Text variant="label" color="textSecondary" style={{ marginTop: space.md }}>
        Time
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.xs }}>
        {TIME_SLOTS.map((slot) => (
          <Chip key={slot} label={slot} selected={slot === time} onPress={() => setTime(slot)} />
        ))}
      </View>
      <Text variant="label" color="textSecondary" style={{ marginTop: space.md }}>
        Place
      </Text>
      <TextInput
        accessibilityLabel="Place"
        value={place}
        onChangeText={setPlace}
        maxLength={PLACE_MAX}
        placeholder="A public place, like a cafe"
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
        label="Suggest this date"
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
