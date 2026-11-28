import React from 'react';
import { View } from 'react-native';
import type { DatePlan } from '../../api/datePlan';
import { Button, Card, Icon, Text, useTheme } from '../../design';
import { formatDay } from '../dates/dateUtils';

interface Props {
  /** The open or confirmed plan, or null to invite planning one. */
  plan: DatePlan | null;
  otherName: string;
  onOpen: () => void;
}

/** Pinned above the composer: "Ready to meet? Plan a date", or the plan you have going. */
export function ReadyToMeetCard({ plan, otherName, onOpen }: Props) {
  const { space } = useTheme();
  const title = !plan
    ? 'Ready to meet?'
    : plan.state === 'CONFIRMED'
      ? 'It is a date'
      : 'Date suggested';
  const body = plan
    ? `${formatDay(plan.date)} · ${plan.time} · ${plan.place}`
    : `Pick a few free evenings. Only the ones you and ${otherName} share show up.`;

  return (
    <Card tone={plan?.state === 'CONFIRMED' ? 'trust' : 'default'} style={{ marginHorizontal: space.sm, marginBottom: space.xs }} testID="ready-to-meet">
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Icon name="calendar" size={18} color="primary" />
        <Text variant="headline" style={{ marginLeft: space.xs, flex: 1 }}>
          {title}
        </Text>
      </View>
      <Text variant="callout" color="textSecondary" style={{ marginTop: space.xxs }}>
        {body}
      </Text>
      <Button
        label={plan ? 'View the plan' : 'Plan a date'}
        size="sm"
        variant={plan ? 'secondary' : 'primary'}
        onPress={onOpen}
        style={{ marginTop: space.sm, alignSelf: 'flex-start' }}
      />
    </Card>
  );
}
