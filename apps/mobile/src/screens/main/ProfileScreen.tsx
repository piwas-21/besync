// design: tokens-only
/**
 * BeSync Profile Screen
 *
 * The Profile tab: a hub, not a second profile page. Header (title, help, settings), the identity
 * card with the completeness ring, one verification row, today's free counters, at most one
 * completeness nudge, the menu in two cards and a quiet sign out. Four states: loading, no profile
 * (create it in Onboarding), could not load (retry), and the profile. The pieces live in features/profile.
 */

import React from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { screenGutter, useTheme } from '../../design';
import { useAuth } from '../../contexts/AuthContext';
import { CompletenessNudge } from '../../features/completeness/NudgeCard';
import { useNudgeDismissals } from '../../features/completeness/useNudgeDismissals';
import { DailyCounters } from '../../features/profile/DailyCounters';
import { NoProfileView } from '../../features/profile/NoProfileView';
import { ProfileHeader, isProfileComplete } from '../../features/profile/ProfileHeader';
import { ProfileMenu } from '../../features/profile/ProfileMenu';
import { ProfileTabHeader } from '../../features/profile/ProfileTabHeader';
import { SignOutAction } from '../../features/profile/SignOutAction';
import { VerificationRow } from '../../features/profile/VerificationRow';
import { useMyProfile } from '../../features/profile/useMyProfile';
import { t } from '../../i18n';

export const ProfileScreen: React.FC = () => {
  const { user } = useAuth();
  const { colors, space } = useTheme();
  const insets = useSafeAreaInsets();
  const nudgeDismissals = useNudgeDismissals();
  const { state, reload } = useMyProfile();
  const userId = user?.id ? String(user.id) : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ProfileTabHeader insetTop={insets.top} />
      {state.status === 'loading' ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('profile.loading')} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: screenGutter,
            paddingTop: space.xs,
            paddingBottom: space.xxl,
            gap: space.md,
          }}
        >
          {state.status === 'ready' ? (
            <>
              <ProfileHeader profile={state.profile} />
              <VerificationRow user={user} />
              <DailyCounters userId={userId} />
              <CompletenessNudge completeness={state.profile.completeness ?? null} {...nudgeDismissals} />
              <ProfileMenu hideEdit={isProfileComplete(state.profile)} />
              <SignOutAction />
            </>
          ) : (
            <NoProfileView reason={state.status} onRetry={() => void reload()} />
          )}
        </ScrollView>
      )}
    </View>
  );
};
