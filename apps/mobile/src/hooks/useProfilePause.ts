/**
 * useProfilePause (T-075)
 * `{ paused, known, loading, error, setPaused }` for the "hide me from new people" switch.
 * `paused` is null (and `known` false) until a read or write has answered, e.g. after a failed
 * first read: the UI must not show the switch as off then.
 * setPaused is optimistic: the value flips at once and rolls back when the request fails.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { profilePauseApi } from '../api/profilePause';
import { track } from '../services/analytics';

export function useProfilePause() {
  const [paused, setPausedState] = useState<boolean | null>(null);
  /** Always the latest value, so concurrent setPaused calls roll back to the right one. */
  const valueRef = useRef<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const mountedRef = useRef(true);
  /** Bumped by every write so a slow initial read cannot overwrite a newer choice. */
  const writeRef = useRef(0);

  const apply = useCallback((value: boolean | null) => {
    valueRef.current = value;
    setPausedState(value);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const startedAt = writeRef.current;
    profilePauseApi
      .get()
      .then((state) => {
        if (mountedRef.current && writeRef.current === startedAt) apply(state.paused);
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
  }, [apply]);

  const setPaused = useCallback(
    async (next: boolean): Promise<boolean> => {
      const previous = valueRef.current;
      writeRef.current += 1;
      const ticket = writeRef.current;
      apply(next);
      setError(null);
      try {
        const state = await profilePauseApi.set(next);
        if (mountedRef.current && writeRef.current === ticket) apply(state.paused);
        track(state.paused ? 'profile_paused' : 'profile_resumed');
        return true;
      } catch (err) {
        if (mountedRef.current && writeRef.current === ticket) {
          apply(previous);
          setError(err);
        }
        return false;
      }
    },
    [apply]
  );

  return { paused, known: paused !== null, loading, error, setPaused };
}
