// design: tokens-only
/**
 * BeSync Discover Screen
 *
 * One person at a time as a story (photo first), a limited daily set, and a calm end of day.
 * This file is the gate: Discover opens only once the user has at least one photo and has finished
 * onboarding (a person whose app was killed mid-setup is sent back to resume it). The deck,
 * the story and the sheets live in features/discover.
 */

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { photosApi } from '../../api/photos';
import { useAuth } from '../../contexts/AuthContext';
import { EmptyState, useTheme } from '../../design';
import { DiscoverDeck } from '../../features/discover/DiscoverDeck';
import { claimOnboardingAutoOpen } from '../../features/discover/onboardingAutoOpen';
import { hasUnfinishedOnboarding } from '../../features/onboarding/draftStore';
import { t } from '../../i18n';

type PhotoGate = 'checking' | 'open' | 'needs-photo' | 'needs-profile' | 'needs-setup' | 'error';

function gateActionLabel(gate: PhotoGate): string {
  if (gate === 'needs-setup') return t('discover.gate.continueSetup');
  if (gate === 'needs-profile') return t('discover.gate.createProfile');
  return t('discover.gate.addPhoto');
}

/** Discover is only available once the user has at least one photo. */
export const DiscoverScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const userId = useAuth().user?.id;
  const [gate, setGate] = useState<PhotoGate>('checking');
  const [attempt, setAttempt] = useState(0);
  // The attempt value of the last check. A changed attempt means an explicit retry.
  const checkedAttemptRef = useRef<number | null>(null);
  // True once any check has produced a gate. Until then every check is explicit,
  // so an interrupted first check can never leave the spinner up forever.
  const resolvedRef = useRef(false);

  // The needs-profile gate opens Onboarding by itself once per person per app run (the memory is
  // module-level, so a remounted screen does not open it again). The visible button is the way back
  // in, so leaving Onboarding never bounces the person straight into it again.
  useEffect(() => {
    // Without a user id nothing is claimed or opened.
    if ((gate !== 'needs-profile' && gate !== 'needs-setup') || !userId || !claimOnboardingAutoOpen(userId)) return;
    navigation.navigate('Onboarding');
  }, [gate, navigation, userId]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      // First check and explicit Retry show the spinner. A plain tab refocus re-checks
      // silently, so the mounted deck (and its place in the feed) is not torn down.
      const explicit = !resolvedRef.current || checkedAttemptRef.current !== attempt;
      checkedAttemptRef.current = attempt;
      if (explicit) {
        // The spinner is up until this check lands; if it is interrupted, the next
        // focus must be explicit again.
        resolvedRef.current = false;
        setGate('checking');
      }
      photosApi
        .list()
        .then(async (photos) => {
          if (!active) return;
          // Setup that was started on this device and not finished resumes before Discover opens.
          const unfinished = userId ? await hasUnfinishedOnboarding(String(userId)) : false;
          if (!active) return;
          resolvedRef.current = true;
          const photoGate = photos.length > 0 ? 'open' : 'needs-photo';
          setGate(unfinished ? 'needs-setup' : photoGate);
        })
        .catch((err) => {
          if (!active) return;
          // A silent re-check that fails keeps the current gate: it never opens Discover
          // and never tears down a working deck over a transient error.
          if (!explicit) return;
          // 404 = no profile yet. Any other failure fails closed with a retry,
          // so the photo rule cannot be bypassed by a server or auth error.
          resolvedRef.current = true;
          setGate(err?.response?.status === 404 ? 'needs-profile' : 'error');
        });
      return () => {
        active = false;
      };
    }, [attempt, userId]),
  );

  const centered = { flex: 1, backgroundColor: colors.bg, justifyContent: 'center' } as const;

  if (gate === 'error') {
    return (
      <View style={centered}>
        <EmptyState
          title={t('discover.loadFailed.title')}
          body={t('discover.loadFailed.body')}
          primaryAction={{ label: t('discover.tryAgain'), onPress: () => setAttempt((n) => n + 1) }}
        />
      </View>
    );
  }

  if (gate === 'checking') {
    return (
      <View style={centered}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('discover.loading')} />
      </View>
    );
  }

  if (gate !== 'open') {
    return (
      <View style={centered}>
        <EmptyState
          title={t('discover.gate.title')}
          body={t('discover.gate.body')}
          primaryAction={{
            label: gateActionLabel(gate),
            onPress: () =>
              gate === 'needs-profile' || gate === 'needs-setup'
                ? navigation.navigate('Onboarding')
                : navigation.navigate('EditProfile', { mode: 'edit' }),
          }}
        />
      </View>
    );
  }

  return <DiscoverDeck />;
};
