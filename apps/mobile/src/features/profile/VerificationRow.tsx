import React from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { User } from '../../api/auth';
import { Icon, PressableScale, Text, useTheme } from '../../design';
import { t } from '../../i18n';
import type { RootStackParamList } from '../../navigation/types';
import { ROW_HEIGHT } from './ProfileEntryRow';

interface Props {
  user: Pick<User, 'photoVerified' | 'soulIdVerified'> | null;
}

/** Verified means the selfie check passed: the same fact as the seal other people see. */
export const isSelfieVerified = (user: Props['user']): boolean => Boolean(user?.photoVerified || user?.soulIdVerified);

/**
 * One row for verification instead of three status chips: the seal and "Verified" once the selfie is
 * confirmed, otherwise a "Get verified" row with its one-line benefit. Both open Verification.
 */
export function VerificationRow({ user }: Readonly<Props>) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, radius, space, elevation } = useTheme();
  const verified = isSelfieVerified(user);
  const title = verified ? t('verification.status.done') : t('profile.verify.get');
  const body = verified ? t('profile.verify.done.body') : t('profile.verify.get.body');

  return (
    <PressableScale
      testID="verification-row"
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={body}
      onPress={() => navigation.navigate('Verification')}
      style={[
        elevation.card,
        {
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: ROW_HEIGHT,
          paddingVertical: space.sm,
          paddingHorizontal: space.md,
          backgroundColor: colors.surface,
          borderColor: verified ? colors.trust : colors.border,
          borderWidth: 1,
          borderRadius: radius.lg,
        },
      ]}
    >
      <View style={{ marginRight: space.sm }}>
        <Icon name="verified" size={28} weight={verified ? 'fill' : 'regular'} color={verified ? 'trust' : 'textSecondary'} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="headline">{title}</Text>
        <Text variant="callout" color="textSecondary">
          {body}
        </Text>
      </View>
      <Icon name="chevronRight" size={20} color="textMuted" />
    </PressableScale>
  );
}
