// design: tokens-only
/**
 * BeSync Public Profile Screen
 *
 * Read-only view of another user's profile (GET /profiles/:id, public DTO: no exact
 * location, only the rounded distanceKm and profile details; prompts are included in that response), shown as the same story
 * as Discover but without like or pass. Offers Report and Block. 404 (missing, inactive or
 * blocked either way) shows a calm "no longer available" state.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../navigation/types';
import { profileApi, PublicProfile } from '../../api/profile';
import { EmptyState, Skeleton, screenGutter, useTheme } from '../../design';
import { ProfileStory } from '../../features/discover/ProfileStory';
import { SafetySheet } from '../../features/safety/SafetySheet';
import { toPublicStoryProfile } from '../../features/discover/storyModel';
import { useProfileSafety } from '../../features/discover/useProfileSafety';
import { useViewerContext } from '../../features/discover/useViewerContext';
import { whyYouTwo } from '../../features/discover/whyYouTwo';
import { t } from '../../i18n';

type Nav = NativeStackNavigationProp<RootStackParamList, 'PublicProfile'>;
type Route = RouteProp<RootStackParamList, 'PublicProfile'>;

export const PublicProfileScreen: React.FC = () => {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const { userId } = params;
  const { colors } = useTheme();
  const viewer = useViewerContext();

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Each load gets a number; leaving the screen (or loading again) retires the older ones.
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const request = (requestRef.current += 1);
    const current = () => request === requestRef.current;
    setIsLoading(true);
    setError(null);
    setUnavailable(false);
    setProfile(null);
    try {
      const loaded = await profileApi.getProfile(userId);
      if (current()) setProfile(loaded);
    } catch (err) {
      if (!current()) return;
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404) setUnavailable(true);
      else setError(t('publicProfile.loadFailed'));
    } finally {
      if (current()) setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
    return () => {
      requestRef.current += 1;
    };
  }, [load]);

  const goBack = useCallback(() => navigation.goBack(), [navigation]);
  const safety = useProfileSafety(profile?.id ?? '', profile?.displayName ?? '', { onDone: goBack });
  const story = useMemo(() => (profile ? toPublicStoryProfile(profile) : null), [profile]);
  const reasons = useMemo(() => (story ? whyYouTwo(viewer, story) : []), [viewer, story]);

  const centered = { flex: 1, backgroundColor: colors.bg, justifyContent: 'center' } as const;

  if (isLoading) {
    return (
      <View
        accessible
        accessibilityLabel={t('publicProfile.loading')}
        style={{ flex: 1, backgroundColor: colors.bg, padding: screenGutter }}
      >
        <Skeleton height={320} />
      </View>
    );
  }

  if (unavailable || error || !profile || !story) {
    return (
      <View style={centered}>
        {unavailable ? (
          <EmptyState
            title={t('publicProfile.unavailable')}
            primaryAction={{ label: t('publicProfile.goBack'), onPress: () => navigation.goBack() }}
          />
        ) : (
          <EmptyState
            title={error ?? t('publicProfile.loadFailed')}
            primaryAction={{ label: t('common.retry'), onPress: () => void load() }}
          />
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ProfileStory
        profile={story}
        reasons={reasons}
        safety={{ onMore: safety.open }}
      />
      <SafetySheet {...safety.sheetProps} onOpenSafetyTips={() => navigation.navigate('HelpSafety')} />
    </View>
  );
};
