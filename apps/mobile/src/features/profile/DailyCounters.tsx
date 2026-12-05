import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { syncSignalApi } from '../../api/syncSignal';
import { Icon, Text, useTheme, type IconName } from '../../design';
import { t } from '../../i18n';
import { useLikeAllowance } from './likeAllowance';

interface Counter {
  remaining: number;
  limit: number;
}

function CounterCard({
  testID,
  icon,
  label,
  counter,
}: Readonly<{
  testID: string;
  icon: IconName;
  label: string;
  counter: Counter | null;
}>) {
  const { colors, radius, space, elevation } = useTheme();
  const value = counter ? `${counter.remaining}/${counter.limit}` : t('profile.counters.valueUnknown');
  const spoken = counter
    ? t('profile.counters.a11y', { label, remaining: counter.remaining, limit: counter.limit })
    : t('profile.counters.unknown', { label });
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={spoken}
      style={[
        elevation.card,
        {
          flex: 1,
          padding: space.md,
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radius.lg,
        },
      ]}
    >
      <Icon name={icon} size={24} color="textSecondary" />
      <Text variant="headline" style={{ marginTop: space.sm }}>
        {value}
      </Text>
      <Text variant="caption" color="textSecondary" style={{ marginTop: space.xxs }}>
        {label}
      </Text>
    </View>
  );
}

/**
 * Today's free allowance, plain: likes left and Sync Signals left, two equal cards side by side.
 * The likes come from what Discover last learned; the Sync Signals are read whenever the tab gains
 * focus. A number we could not read shows as a dash, never a guess.
 */
export function DailyCounters({ userId }: Readonly<{ userId: string | undefined }>) {
  const { space } = useTheme();
  const likes = useLikeAllowance(userId);
  const [signals, setSignals] = useState<Counter | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      syncSignalApi
        .getRemaining()
        .then((r) => active && setSignals(r.dailyLimit > 0 ? { remaining: r.remaining, limit: r.dailyLimit } : null))
        .catch(() => undefined);
      return () => {
        active = false;
      };
    }, []),
  );

  return (
    <View testID="daily-counters" style={{ flexDirection: 'row', gap: space.md }}>
      <CounterCard
        testID="counter-likes"
        icon="heart"
        label={t('profile.counters.likes')}
        counter={likes ? { remaining: likes.remaining, limit: likes.limit } : null}
      />
      <CounterCard testID="counter-signals" icon="syncSignal" label={t('profile.counters.signals')} counter={signals} />
    </View>
  );
}
