/**
 * useProfilePause (T-075)
 * `{ paused, loading, error, setPaused }` for the "hide me from new people" switch.
 * setPaused is optimistic: the value flips at once and rolls back when the request fails.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { profilePauseApi } from '../api/profilePause';
import { track } from '../services/analytics';

export function useProfilePause() {
  const [paused, setPausedState] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const mountedRef = useRef(true);
  /** Bumped by every write so a slow initial read cannot overwrite a newer choice. */
  const writeRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    const startedAt = writeRef.current;
    profilePauseApi
      .get()
      .then((state) => {
        if (mountedRef.current && writeRef.current === startedAt) setPausedState(state.paused);
      })
      .catch((err: unknown) => {
        if (mountedRef.current) setError(err);
      })
      .finally(() => {
        if (mountedRef.current) setLoading(false);
      });
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const setPaused = useCallback(
    async (next: boolean): Promise<boolean> => {
      const previous = paused;
      writeRef.current += 1;
      const ticket = writeRef.current;
      setPausedState(next);
      setError(null);
      try {
        const state = await profilePauseApi.set(next);
        if (mountedRef.current && writeRef.current === ticket) setPausedState(state.paused);
        track(state.paused ? 'profile_paused' : 'profile_resumed');
        return true;
      } catch (err) {
        if (mountedRef.current && writeRef.current === ticket) {
          setPausedState(previous);
          setError(err);
        }
        return false;
      }
    },
    [paused]
  );

  return { paused, loading, error, setPaused };
}
