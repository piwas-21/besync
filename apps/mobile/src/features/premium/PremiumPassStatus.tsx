// design: tokens-only
/** What a pass holder sees: expiry (or paused days), pause/resume, and the benefits table. */
import React from 'react';
import { View } from 'react-native';
import type { SubscriptionStatus } from '../../api/subscription';
import { Button, Text, useTheme } from '../../design';
import { t, tp } from '../../i18n';
import { BenefitsTable } from './BenefitsTable';
import { passDaysLeft } from './passDaysLeft';
import { formatDate, pauseHint } from './premiumText';

type PassStatusProps = Readonly<{
  status: SubscriptionStatus;
  busy: boolean;
  onResume: () => void;
  onPause: (status: SubscriptionStatus) => void;
}>;

function PauseControls({ status, busy, onPause }: Readonly<Omit<PassStatusProps, 'onResume'>>) {
  const { space } = useTheme();
  return (
    <>
      <Button
        label={t('premium.pause')}
        variant="secondary"
        onPress={() => onPause(status)}
        disabled={busy || status.freezesLeft <= 0 || passDaysLeft(status.expiresAt) <= 0}
      />
      <Text variant="caption" color="textSecondary" style={{ marginTop: space.xs }}>
        {pauseHint(status.freezesLeft, status.expiresAt)}
      </Text>
    </>
  );
}

export function PremiumPassStatus({ status, busy, onResume, onPause }: PassStatusProps) {
  const { space } = useTheme();
  return (
    <>
      <Text variant="title1" accessibilityRole="header">
        {status.isFrozen ? t('premium.paused.title') : t('premium.active.title')}
      </Text>
      <Text variant="body" color="textSecondary" style={{ marginTop: space.xs, marginBottom: space.md }}>
        {status.isFrozen
          ? tp('premium.paused.body', status.remainingDays ?? 0)
          : t('premium.active.body', { date: formatDate(status.expiresAt) })}
      </Text>
      <Text variant="caption" color="textSecondary">
        {t('premium.pausesLeft', { count: status.freezesLeft })}
      </Text>

      <View style={{ marginTop: space.lg }}>
        {status.isFrozen ? (
          <Button label={t('premium.resume')} onPress={onResume} disabled={busy} />
        ) : (
          <PauseControls status={status} busy={busy} onPause={onPause} />
        )}
      </View>

      <BenefitsTable />
    </>
  );
}
