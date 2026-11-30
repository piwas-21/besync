// design: tokens-only
/**
 * BeSync Profile Screen
 *
 * Your own profile from the backend. Four states: loading, no profile (create it in Onboarding),
 * could not load (retry), and the profile with its menu. The pieces live in features/profile.
 */

import React from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, screenGutter, useTheme } from '../../design';
import { useAuth } from '../../contexts/AuthContext';
import { HelpAction } from '../../features/profile/HelpAction';
import { NoProfileView } from '../../features/profile/NoProfileView';
import { ProfileHeader } from '../../features/profile/ProfileHeader';
import { ProfileMenu } from '../../features/profile/ProfileMenu';
import { SignOutAction } from '../../features/profile/SignOutAction';
import { VerificationBadges } from '../../features/profile/VerificationBadges';
import { useMyProfile } from '../../features/profile/useMyProfile';
import { t } from '../../i18n';
import type { RootStackParamList } from '../../navigation/types';

export const ProfileScreen: React.FC = () => {
  const { user } = useAuth();
  const { colors, space } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { state, reload } = useMyProfile();

  if (state.status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('profile.loading')} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: screenGutter, paddingBottom: space.xxl }}
    >
      <HelpAction />
      {state.status === 'ready' ? (
        <>
          <ProfileHeader profile={state.profile} />
          {state.profile.completeness && state.profile.completeness.score < 100 ? (
            <View style={{ marginBottom: space.lg }}>
              <Button
                label={t('completeness.cta')}
                accessibilityHint={t('completeness.cta.hint')}
                variant="secondary"
                onPress={() => navigation.navigate('ProfileCompleteness')}
              />
            </View>
          ) : null}
          <View style={{ marginBottom: space.lg }}>
            <VerificationBadges user={user} />
          </View>
          <ProfileMenu />
          <SignOutAction />
        </>
      ) : (
        <NoProfileView reason={state.status} onRetry={() => void reload()} />
      )}
    </ScrollView>
  );
};
