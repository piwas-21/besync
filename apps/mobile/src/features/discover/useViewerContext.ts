/**
 * useViewerContext / useViewer
 * The few public facts about the signed-in person that "Why you two" compares with another
 * profile, and their profile completeness (T-116) from the same fetch. Best effort: without
 * them the card and the nudge simply stay hidden.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../../contexts/AuthContext';
import { profileApi, type CompletenessData, type Profile } from '../../api/profile';
import type { PublicProfileDetails } from '../profileDetails/types';
import type { WhyMe } from './whyYouTwo';

/** Only the fields "Why you two" compares (T-117 D1); null columns are left out. */
function compareDetails(profile: Profile): PublicProfileDetails {
  return {
    ...(profile.kidsWants ? { kidsWants: profile.kidsWants } : {}),
    ...(profile.smoking ? { smoking: profile.smoking } : {}),
    interests: profile.interests ?? [],
    lookingFor: profile.lookingFor ?? [],
    languages: profile.languages ?? [],
  };
}

export interface Viewer {
  context: WhyMe | null;
  completeness: CompletenessData | null;
}

export function useViewerContext(): WhyMe | null {
  return useViewer().context;
}

export function useViewer(): Viewer {
  const { user } = useAuth();
  const [mine, setMine] = useState<Profile | null>(null);

  const navigation = useNavigation();
  const requestRef = useRef(0);
  const inFlightRef = useRef(false);

  const load = useCallback(() => {
    requestRef.current += 1;
    const request = requestRef.current;
    inFlightRef.current = true;
    profileApi
      .getMyProfile()
      .then((profile) => {
        if (request === requestRef.current) setMine(profile);
      })
      .catch(() => undefined)
      .finally(() => {
        if (request === requestRef.current) inFlightRef.current = false;
      });
  }, []);

  // The focus event React Navigation emits on first mount arrives while the mount load is still
  // running: it must not fetch the same profile again. Later focus events refresh as before.
  const refreshOnFocus = useCallback(() => {
    if (!inFlightRef.current) load();
  }, [load]);

  // Load on mount and again whenever the screen regains focus: a field filled in on an edit
  // screen must drop out of the nudge (and the "Why you two" inputs) without a restart.
  useEffect(() => {
    load();
    const unsubscribe = navigation?.addListener?.('focus', refreshOnFocus);
    return () => {
      // Unmounting retires a request still in flight.
      requestRef.current += 1;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [load, refreshOnFocus, navigation]);

  const verified = !!(user?.photoVerified || user?.soulIdVerified);
  return useMemo(
    () => ({
      context: mine
        ? {
            datingMode: mine.datingMode ?? null,
            verified,
            promptQuestionIds: (mine.prompts ?? []).map((p) => p.prompt.id),
            details: compareDetails(mine),
          }
        : null,
      completeness: mine?.completeness ?? null,
    }),
    [mine, verified],
  );
}
