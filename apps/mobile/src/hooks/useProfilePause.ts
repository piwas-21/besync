/**
 * useProfilePause (T-075, shared since T-080)
 * `{ paused, known, loading, error, setPaused, refresh }` for the "hide me from new people" switch.
 * The state lives in ProfilePauseProvider, so every consumer shares one read and one value.
 * `paused` is null (and `known` false) until a read or write has answered, e.g. after a failed
 * first read: the UI must not show the switch as off then.
 * setPaused is optimistic: the value flips at once and rolls back when the request fails.
 * refresh() reads again, for the retry after a failed read.
 */

import { useContext, useEffect } from 'react';
import { ProfilePauseContext } from '../contexts/ProfilePauseContext';

export function useProfilePause() {
  const shared = useContext(ProfilePauseContext);
  if (!shared) throw new Error('useProfilePause needs a ProfilePauseProvider above it');
  const { paused, loading, error, ensureLoaded, refresh, setPaused } = shared;

  useEffect(() => {
    ensureLoaded();
  }, [ensureLoaded]);

  return { paused, known: paused !== null, loading, error, setPaused, refresh };
}
