import React from 'react';
import { Share, View } from 'react-native';
import type { DatePlan } from '../../api/datePlan';
import { Button, Card, Chip, Text, useTheme } from '../../design';
import { checkInOptions, sameInstant, shareText } from './dateUtils';

interface Props {
  plan: DatePlan;
  busy: boolean;
  onSetCheckIn: (at: string) => void;
  onRemoveCheckIn: () => void;
}

/**
 * Safety for a confirmed date: share the day, time and place with a friend through the OS
 * share sheet (text built on the phone, nothing about the match), and a check-in time.
 */
export function DateSafety({ plan, busy, onSetCheckIn, onRemoveCheckIn }: Props) {
  const { space } = useTheme();
  const options = checkInOptions(plan);
  const current = plan.checkIn ? options.find((o) => sameInstant(o.at, plan.checkIn!.at)) : undefined;

  const share = () => {
    Share.share({ message: shareText(plan) }).catch(() => undefined);
  };

  return (
    <Card style={{ marginTop: space.md }} testID="date-safety">
      <Text variant="headline" accessibilityRole="header">
        Stay safe
      </Text>
      <Text variant="callout" color="textSecondary" style={{ marginTop: space.xxs }}>
        Meet in a public place and tell a friend where you will be.
      </Text>
      <Button
        label="Share with a friend"
        icon="share-2"
        variant="secondary"
        onPress={share}
        accessibilityHint="Shares the day, time and place only"
        style={{ marginTop: space.sm }}
      />
      <Text variant="label" color="textSecondary" style={{ marginTop: space.md }}>
        Check in with me at
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.xs }}>
        {options.map((option) => (
          <Chip
            key={option.at}
            label={option.label}
            selected={current?.at === option.at}
            disabled={busy}
            onPress={() => onSetCheckIn(option.at)}
            accessibilityHint={`We check in on you ${option.hours} hour${option.hours === 1 ? '' : 's'} after the start`}
          />
        ))}
      </View>
      {plan.checkIn ? (
        <View style={{ marginTop: space.sm }}>
          <Text variant="callout">
            {plan.checkIn.sent
              ? 'We checked in on you.'
              : `We will check in on you${current ? ` at ${current.label}` : ''}.`}
          </Text>
          <Button
            label="Remove check-in"
            variant="quiet"
            size="sm"
            disabled={busy}
            onPress={onRemoveCheckIn}
            style={{ alignSelf: 'flex-start' }}
          />
        </View>
      ) : null}
    </Card>
  );
}
