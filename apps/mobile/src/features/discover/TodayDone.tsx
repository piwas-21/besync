import React, { useMemo } from 'react';
import { View } from 'react-native';
import { Button, Card, Text, screenGutter, useTheme } from '../../design';
import { useSubscription } from '../../contexts/SubscriptionContext';
import { t, tp } from '../../i18n';
import { TodayDoneIllustration } from '../../design/illustrations';
import { PauseToggle } from '../pause/PauseToggle';
import { formatResetTime } from './resetTime';

interface Props {
  /** People per day on this plan (the feed's dailyLimit); 0 when unknown. */
  dailyLimit: number;
  remainingPicks: number;
  onOpenChats: () => void;
  onOpenPremium: () => void;
}

/** The calm end of the day. No clock, no streak: new people come tomorrow. */
export function TodayDone({ dailyLimit, remainingPicks, onOpenChats, onOpenPremium }: Props) {
  const { space } = useTheme();
  const { isPremium, status } = useSubscription();
  // A paused pass is not "premium" to the server, but it is still theirs to manage (resume).
  const hasPass = isPremium || !!status?.isFrozen;
  // When the next set arrives: the local time of the next daily reset (T-197), not a countdown.
  const resetTime = useMemo(() => formatResetTime(new Date()), []);

  const body =
    remainingPicks > 0
      ? tp('discover.today.picksLeft', remainingPicks)
      : dailyLimit > 0
        ? t('discover.today.seen', { limit: dailyLimit })
        : t('discover.today.evening');

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: screenGutter }}>
      <TodayDoneIllustration />
      <Text variant="title2" accessibilityRole="header" style={{ textAlign: 'center', marginTop: space.md }}>
        {t('discover.today.title')}
      </Text>
      <Text variant="body" color="textSecondary" style={{ textAlign: 'center', marginTop: space.xs }}>
        {body}
      </Text>
      {resetTime ? (
        <Text testID="reset-time" variant="callout" color="textSecondary" style={{ textAlign: 'center', marginTop: space.xs }}>
          {t('discover.today.resetAt', { time: resetTime })}
        </Text>
      ) : null}
      <View style={{ marginTop: space.xl, alignSelf: 'stretch' }}>
        <Button label={t('discover.today.openChats')} onPress={onOpenChats} />
      </View>
      {/* No upsell here (2026-11-29 decision): only someone who already has a pass gets its link. */}
      {hasPass ? (
        <View style={{ marginTop: space.xs }}>
          <Button label={t('discover.today.managePremium')} variant="quiet" size="sm" onPress={onOpenPremium} />
        </View>
      ) : null}
      {/* The free profile pause: separate from the pass above, which is about Premium only. */}
      <View style={{ marginTop: space.xl, alignSelf: 'stretch' }}>
        <Card padding="md">
          <PauseToggle />
        </Card>
      </View>
    </View>
  );
}
