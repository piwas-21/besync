import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Icon, Text, screenGutter, useTheme } from '../../design';
import { useSubscription } from '../../contexts/SubscriptionContext';
import { getSubscriptionErrorMessage } from '../../api/subscription';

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
  const { isPremium, status, pause } = useSubscription();
  const [pausing, setPausing] = useState(false);
  const paused = !!status?.isFrozen;

  const body =
    remainingPicks > 0
      ? `You have ${remainingPicks} picks left. New people appear as they join, and a fresh set arrives tomorrow.`
      : dailyLimit > 0
        ? `You have seen today's ${dailyLimit} people. Spend the evening on the conversations you have.`
        : 'Spend the evening on the conversations you have.';

  const confirmPause = () => {
    Alert.alert(
      'Pause your pass?',
      'Your remaining Premium days are kept. You can resume any time in Premium.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Pause',
          onPress: async () => {
            setPausing(true);
            try {
              await pause();
            } catch (err) {
              Alert.alert('Error', getSubscriptionErrorMessage(err, 'Could not pause your pass. Please try again.'));
            } finally {
              setPausing(false);
            }
          },
        },
      ],
    );
  };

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
        {isPremium ? (
          <Button label="Pause my pass" variant="quiet" size="sm" loading={pausing} onPress={confirmPause} />
        ) : paused ? (
          <Text variant="callout" color="textSecondary" style={{ textAlign: 'center' }}>
            Your Premium pass is paused.
          </Text>
        ) : (
          <Button label="See Premium" variant="quiet" size="sm" onPress={onOpenPremium} />
        )}
      </View>
    </View>
  );
}
