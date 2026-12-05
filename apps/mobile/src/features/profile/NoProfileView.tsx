import React from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Card, EmptyState, Text, useTheme } from '../../design';
import { useAuth } from '../../contexts/AuthContext';
import { t } from '../../i18n';
import type { RootStackParamList } from '../../navigation/types';
import { SignOutAction } from './SignOutAction';

interface Props {
  /** 'none': no profile yet (offer to create). 'error': it could not be loaded (offer to retry). */
  reason: 'none' | 'error';
  onRetry: () => void;
}

/** What Profile shows without a profile to display. The account (email, sign out) stays reachable. */
export function NoProfileView({ reason, onRetry }: Readonly<Props>) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user } = useAuth();
  const { space } = useTheme();

  return (
    <View>
      <View style={{ marginTop: space.x4 }}>
        {reason === 'none' ? (
          <EmptyState
            title={t('profile.create.title')}
            body={t('profile.create.body')}
            primaryAction={{ label: t('profile.create.cta'), onPress: () => navigation.navigate('Onboarding') }}
          />
        ) : (
          <EmptyState
            title={t('profile.loadFailed.title')}
            body={t('profile.loadFailed.body')}
            primaryAction={{ label: t('profile.retry'), onPress: onRetry }}
          />
        )}
      </View>

      <View style={{ marginTop: space.xl }}>
        <Text variant="title2" accessibilityRole="header" style={{ marginBottom: space.xs }}>
          {t('profile.account')}
        </Text>
        <Card padding="md" style={{ marginBottom: space.md }}>
          <Text variant="label" color="textSecondary">
            {t('profile.email')}
          </Text>
          <Text variant="body">{user?.email}</Text>
        </Card>
        <SignOutAction />
      </View>
    </View>
  );
}
