import React from 'react';
import { Share, View } from 'react-native';
import type { DatePlan } from '../../api/datePlan';
import { Button, Card, Chip, Text, useTheme } from '../../design';
import { t, tp } from '../../i18n';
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
export function DateSafety({ plan, busy, onSetCheckIn, onRemoveCheckIn }: Readonly<Props>) {
  const { space } = useTheme();
  const options = checkInOptions(plan);
  const current = plan.checkIn ? options.find((o) => sameInstant(o.at, plan.checkIn!.at)) : undefined;

  const share = () => {
    Share.share({ message: shareText(plan) }).catch(() => undefined);
  };

  return (
    <Card style={{ marginTop: space.md }} testID="date-safety">
      <Text variant="headline" accessibilityRole="header">
        {t('dates.safety.title')}
      </Text>
      <Text variant="callout" color="textSecondary" style={{ marginTop: space.xxs }}>
        {t('dates.safety.text')}
      </Text>
      <Button
        label={t('dates.safety.share')}
        icon="share"
        variant="secondary"
        onPress={share}
        accessibilityHint={t('dates.safety.shareHint')}
        style={{ marginTop: space.sm }}
      />
      <Text variant="label" color="textSecondary" style={{ marginTop: space.md }}>
        {t('dates.safety.checkInLabel')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm, marginTop: space.xs }}>
        {options.map((option) => (
          <Chip
            key={option.at}
            label={option.label}
            selected={current?.at === option.at}
            disabled={busy}
            onPress={() => onSetCheckIn(option.at)}
            accessibilityHint={tp('dates.safety.checkInHint', option.hours)}
          />
        ))}
      </View>
      {plan.checkIn ? (
        <View style={{ marginTop: space.sm }}>
          <Text variant="callout">
            {plan.checkIn.sent
              ? t('dates.safety.checkedIn')
              : current
                ? t('dates.safety.willCheckAt', { time: current.label })
                : t('dates.safety.willCheck')}
          </Text>
          <Button
            label={t('dates.safety.remove')}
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
