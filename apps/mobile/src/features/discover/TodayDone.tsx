import React from 'react';
import { View } from 'react-native';
import { Button, Card, Icon, Text, screenGutter, useTheme } from '../../design';
import { useSubscription } from '../../contexts/SubscriptionContext';
import { t, tp } from '../../i18n';
import { PauseToggle } from '../pause/PauseToggle';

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

  const body =
    remainingPicks > 0
      ? tp('discover.today.picksLeft', remainingPicks)
      : dailyLimit > 0
        ? t('discover.today.seen', { limit: dailyLimit })
        : t('discover.today.evening');

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: screenGutter }}>
      <Icon name="moon" size={40} color="textSecondary" />
      <Text variant="title2" accessibilityRole="header" style={{ textAlign: 'center', marginTop: space.lg }}>
        {t('discover.today.title')}
      </Text>
      <Text variant="body" color="textSecondary" style={{ textAlign: 'center', marginTop: space.xs }}>
        {body}
      </Text>
      <View style={{ marginTop: space.xl, alignSelf: 'stretch' }}>
        <Button label={t('discover.today.openChats')} onPress={onOpenChats} />
      </View>
      <View style={{ marginTop: space.xs }}>
        <Button
          label={hasPass ? t('discover.today.managePremium') : t('discover.today.seePremium')}
          variant="quiet"
          size="sm"
          onPress={onOpenPremium}
        />
      </View>
      {/* The free profile pause: separate from the pass above, which is about Premium only. */}
      <View style={{ marginTop: space.xl, alignSelf: 'stretch' }}>
        <Card padding="md">
          <PauseToggle />
        </Card>
      </View>
    </View>
  );
}
