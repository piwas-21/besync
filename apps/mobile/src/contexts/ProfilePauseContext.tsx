/**
 * ProfilePauseProvider (T-080): one shared "hide me from new people" state for every consumer
 * (Settings switch, Today-done switch, paused notice), so the screen does a single GET and a write
 * from one place shows up in all of them.
 * The read is lazy: it starts when the first consumer mounts (see useProfilePause), never before.
 * `enabled` is the signed-in flag: turning it off (logout) drops the state and ignores any answer
 * that is still on its way.
 */

import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { profilePauseApi } from '../api/profilePause';
import { track } from '../services/analytics';

export interface ProfilePauseValue {
  paused: boolean | null;
  loading: boolean;
  error: unknown;
  /** Starts the first read when nothing is known yet and no read is running. */
  ensureLoaded: () => void;
  /** Reads again (after a failed read); a read that is already running is reused. */
  refresh: () => void;
  setPaused: (next: boolean) => Promise<boolean>;
}

export const ProfilePauseContext = createContext<ProfilePauseValue | null>(null);

interface Props {
  enabled: boolean;
  children: React.ReactNode;
}

export function ProfilePauseProvider({ enabled, children }: Readonly<Props>) {
  const [pausedValue, setPausedValue] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  /** Always the latest value, so concurrent writes roll back to the right one. */
  const valueRef = useRef<boolean | null>(null);
  const inflightRef = useRef(false);
  /** True after a failed read: new consumers do not start their own read, refresh() is the one retry. */
  const failedRef = useRef(false);
  /** Bumped by every write so a slow read cannot overwrite a newer choice. */
  const writeRef = useRef(0);
  /** Bumped when the provider is disabled or unmounted: answers of an older epoch are dropped. */
  const epochRef = useRef(0);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const apply = useCallback((value: boolean | null) => {
    valueRef.current = value;
    setPausedValue(value);
  }, []);

  useEffect(() => {
    if (enabled) return;
    epochRef.current += 1;
    inflightRef.current = false;
    failedRef.current = false;
    valueRef.current = null;
    setPausedValue(null);
    setLoading(true);
    setError(null);
  }, [enabled]);

  useEffect(
    () => () => {
      // Abandon the running read too, so a remount (StrictMode) starts a fresh one.
      epochRef.current += 1;
      inflightRef.current = false;
    },
    [],
  );

  const startRead = useCallback(() => {
    if (!enabledRef.current || inflightRef.current) return;
    inflightRef.current = true;
    failedRef.current = false;
    const epoch = epochRef.current;
    const startedAt = writeRef.current;
    setLoading(true);
    setError(null);
    profilePauseApi
      .get()
      .then((state) => {
        if (epochRef.current === epoch && writeRef.current === startedAt) apply(state.paused);
      })
      .catch((err: unknown) => {
        if (epochRef.current !== epoch) return;
        failedRef.current = true;
        setError(err);
      })
      .finally(() => {
        if (epochRef.current !== epoch) return;
        inflightRef.current = false;
        setLoading(false);
      });
  }, [apply]);

  const ensureLoaded = useCallback(() => {
    if (valueRef.current === null && !failedRef.current) startRead();
  }, [startRead]);

  const setPaused = useCallback(
    async (next: boolean): Promise<boolean> => {
      const epoch = epochRef.current;
      const previous = valueRef.current;
      writeRef.current += 1;
      const ticket = writeRef.current;
      apply(next);
      setError(null);
      try {
        const state = await profilePauseApi.set(next);
        if (epochRef.current === epoch && writeRef.current === ticket) apply(state.paused);
        // A write that lands after logout (or unmount) is neither applied nor tracked.
        if (epochRef.current === epoch) track(state.paused ? 'profile_paused' : 'profile_resumed');
        return true;
      } catch (err) {
        if (epochRef.current === epoch && writeRef.current === ticket) {
          apply(previous);
          setError(err);
        }
        return false;
      }
    },
    [apply],
  );

  const value = useMemo<ProfilePauseValue>(
    () => ({ paused: pausedValue, loading, error, ensureLoaded, refresh: startRead, setPaused }),
    [pausedValue, loading, error, ensureLoaded, startRead, setPaused],
  );

  return <ProfilePauseContext.Provider value={value}>{children}</ProfilePauseContext.Provider>;
}
