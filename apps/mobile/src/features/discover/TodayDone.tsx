import React from 'react';
import { View } from 'react-native';
import { Button, Icon, Text, screenGutter, useTheme } from '../../design';
import { useSubscription } from '../../contexts/SubscriptionContext';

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
      ? `You have ${remainingPicks} picks left. New people appear as they join, and a fresh set arrives tomorrow.`
      : dailyLimit > 0
        ? `You have seen today's ${dailyLimit} people. Spend the evening on the conversations you have.`
        : 'Spend the evening on the conversations you have.';

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: screenGutter }}>
      <Icon name="moon" size={40} color="textSecondary" />
      <Text variant="title2" accessibilityRole="header" style={{ textAlign: 'center', marginTop: space.lg }}>
        {"That's today's set — new people tomorrow"}
      </Text>
      <Text variant="body" color="textSecondary" style={{ textAlign: 'center', marginTop: space.xs }}>
        {body}
      </Text>
      <View style={{ marginTop: space.xl, alignSelf: 'stretch' }}>
        <Button label="Open your chats" onPress={onOpenChats} />
      </View>
      <View style={{ marginTop: space.xs }}>
        <Button
          label={hasPass ? 'Manage Premium' : 'See Premium'}
          variant="quiet"
          size="sm"
          onPress={onOpenPremium}
        />
      </View>
    </View>
  );
}
