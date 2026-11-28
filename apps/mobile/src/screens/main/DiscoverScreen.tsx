// design: tokens-only
/**
 * BeSync Discover Screen
 *
 * One person at a time as a story (photo first), a limited daily set, and a calm end of day.
 * This file is the gate: Discover opens only once the user has at least one photo. The deck,
 * the story and the sheets live in features/discover.
 */

import React, { useState, useRef, useCallback } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { photosApi } from '../../api/photos';
import { EmptyState, useTheme } from '../../design';
import { DiscoverDeck } from '../../features/discover/DiscoverDeck';

type PhotoGate = 'checking' | 'open' | 'needs-photo' | 'needs-profile' | 'error';

/** Discover is only available once the user has at least one photo. */
export const DiscoverScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const [gate, setGate] = useState<PhotoGate>('checking');
  const [attempt, setAttempt] = useState(0);
  // The attempt value of the last check. A changed attempt means an explicit retry.
  const checkedAttemptRef = useRef<number | null>(null);
  // True once any check has produced a gate. Until then every check is explicit,
  // so an interrupted first check can never leave the spinner up forever.
  const resolvedRef = useRef(false);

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
        .then((photos) => {
          if (!active) return;
          resolvedRef.current = true;
          setGate(photos.length > 0 ? 'open' : 'needs-photo');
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
    }, [attempt]),
  );

  const centered = { flex: 1, backgroundColor: colors.bg, justifyContent: 'center' } as const;

  if (gate === 'error') {
    return (
      <View style={centered}>
        <EmptyState
          title="Couldn't load Discover"
          body="Check your connection and try again."
          primaryAction={{ label: 'Try again', onPress: () => setAttempt((n) => n + 1) }}
        />
      </View>
    );
  }

  if (gate === 'checking') {
    return (
      <View style={centered}>
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel="Loading Discover" />
      </View>
    );
  }

  if (gate !== 'open') {
    return (
      <View style={centered}>
        <EmptyState
          title="Add a photo to start discovering"
          body="Profiles need at least one photo before you can see and be seen."
          primaryAction={{
            label: gate === 'needs-profile' ? 'Create profile' : 'Add a photo',
            onPress: () => navigation.navigate('EditProfile', { mode: gate === 'needs-profile' ? 'create' : 'edit' }),
          }}
        />
      </View>
    );
  }

  return <DiscoverDeck />;
};
