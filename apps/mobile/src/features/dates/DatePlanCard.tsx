import React, { useState } from 'react';
import { View } from 'react-native';
import type { CancelReasonKey, DatePlan } from '../../api/datePlan';
import { Button, Card, Chip, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import { cancelReasons } from './dateCopy';
import { formatDay } from './dateUtils';

interface Props {
  plan: DatePlan;
  /** The other person proposed it and it is open: only they may accept or decline. */
  canAnswer: boolean;
  mine: boolean;
  otherName: string;
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onCancel: (reason?: CancelReasonKey) => void;
}

function headline(plan: DatePlan, mine: boolean, otherName: string): string {
  if (plan.state === 'CONFIRMED') return t('dates.card.itIsADate');
  return mine ? t('dates.card.waiting', { name: otherName }) : t('dates.card.suggested', { name: otherName });
}

/** The waiting or confirmed plan: answer it (other person), or cancel it with a reason. */
export function DatePlanCard({ plan, canAnswer, mine, otherName, busy, onAccept, onDecline, onCancel }: Readonly<Props>) {
  const { space } = useTheme();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState<CancelReasonKey | undefined>(undefined);
  const canCancel = plan.state === 'CONFIRMED' || (plan.state === 'PROPOSED' && mine);

  return (
    <Card tone={plan.state === 'CONFIRMED' ? 'trust' : 'default'} testID="date-plan-card">
      <Text variant="headline" accessibilityRole="header">
        {headline(plan, mine, otherName)}
      </Text>
      <Text variant="title2" style={{ marginTop: space.xs }}>
        {`${formatDay(plan.date)} · ${plan.time}`}
      </Text>
      <Text variant="body" color="textSecondary" style={{ marginTop: space.xxs }}>
        {plan.place}
      </Text>
      {plan.note ? (
        <Text variant="callout" style={{ marginTop: space.xs }}>
          {plan.note}
        </Text>
      ) : null}

      {canAnswer ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm, marginTop: space.md }}>
          <Button label={t('dates.card.accept')} haptic="commit" loading={busy} onPress={onAccept} />
          <Button label={t('dates.card.decline')} variant="secondary" disabled={busy} onPress={onDecline} />
        </View>
      ) : null}

      {canCancel && !cancelling ? (
        <Button
          label={t('dates.card.cancel')}
          variant="quiet"
          size="sm"
          onPress={() => setCancelling(true)}
          style={{ marginTop: space.sm, alignSelf: 'flex-start' }}
        />
      ) : null}

      {canCancel && cancelling ? (
        <View style={{ marginTop: space.md }}>
          <Text variant="label" color="textSecondary">
            {t('dates.card.tellWhy', { name: otherName })}
          </Text>
          <View style={{ gap: space.xs, marginTop: space.xs }}>
            {cancelReasons().map((r) => (
              <Chip
                key={r.key}
                label={r.label}
                selected={reason === r.key}
                onPress={() => setReason(reason === r.key ? undefined : r.key)}
              />
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xs, rowGap: space.sm, marginTop: space.sm }}>
            <Button label={t('dates.card.cancelConfirm')} variant="danger" loading={busy} onPress={() => onCancel(reason)} />
            <Button label={t('dates.card.keep')} variant="secondary" onPress={() => setCancelling(false)} />
          </View>
        </View>
      ) : null}
    </Card>
  );
}
