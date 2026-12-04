import React from 'react';
import { View } from 'react-native';
import type { DatePlan } from '../../api/datePlan';
import { Button, Card, Icon, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { formatDay } from '../dates/dateUtils';

interface Props {
  /** The open or confirmed plan, or null to invite planning one. */
  plan: DatePlan | null;
  otherName: string;
  onOpen: () => void;
}

/** Pinned above the composer: "Ready to meet? Plan a date", or the plan you have going. */
export function ReadyToMeetCard({ plan, otherName, onOpen }: Readonly<Props>) {
  const { space } = useTheme();
  const title = !plan
    ? t('chat.ready.title')
    : plan.state === 'CONFIRMED'
      ? t('chat.ready.titleConfirmed')
      : t('chat.ready.titleProposed');
  const body = plan
    ? `${formatDay(plan.date)} · ${plan.time} · ${plan.place}`
    : t('chat.ready.body', { name: otherName });

  return (
    <Card tone={plan?.state === 'CONFIRMED' ? 'trust' : 'default'} style={{ marginHorizontal: space.sm, marginBottom: space.xs }} testID="ready-to-meet">
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Icon name="calendar" size={20} color="primary" />
        <Text variant="headline" style={{ marginLeft: space.xs, flex: 1 }}>
          {title}
        </Text>
      </View>
      <Text variant="callout" color="textSecondary" style={{ marginTop: space.xxs }}>
        {body}
      </Text>
      <Button
        label={plan ? t('chat.ready.viewPlan') : t('chat.ready.planDate')}
        size="sm"
        variant={plan ? 'secondary' : 'primary'}
        onPress={onOpen}
        style={{ marginTop: space.sm, alignSelf: 'flex-start' }}
      />
    </Card>
  );
}
