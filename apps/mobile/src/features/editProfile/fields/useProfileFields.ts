import { useCallback, useEffect, useRef, useState } from 'react';
import { profileApi, type Profile, type UpdateProfileData } from '../../../api';

export type ProfileFieldsStatus = 'loading' | 'ready' | 'error';

/** The server's own words for a failed PATCH (a string or a list), or null. */
export function serverMessage(error: unknown): string | null {
  const message = (error as { response?: { data?: { message?: string | string[] } } } | null)?.response?.data
    ?.message;
  if (Array.isArray(message)) return message.join('\n');
  return typeof message === 'string' && message.length > 0 ? message : null;
}

type Values = Record<string, unknown>;

/** What the server stored for a key: its PATCH answer when it carries the key, else what was sent. */
function confirmedValue(response: unknown, key: string, sent: unknown): unknown {
  const body = response as Values | null | undefined;
  return body && typeof body === 'object' && key in body ? body[key] : sent;
}

/**
 * The person's own profile for the editor, and per-field saves. Each save sends only the keys it is
 * given (PATCH /profiles/me); there is no screen-wide save. `savedCount` goes up with every accepted
 * save, so the Preview tab knows its copy is stale.
 */
export function useProfileFields() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState<ProfileFieldsStatus>('loading');
  const [savedCount, setSavedCount] = useState(0);
  const mounted = useRef(true);
  const profileRef = useRef<Profile | null>(null);
  // Per key: the value the server last confirmed (a load or an accepted write) and how many writes
  // are still out. A failure shows the confirmed value once nothing newer is in flight.
  const confirmed = useRef<Values>({});
  const inFlight = useRef<Record<string, number>>({});

  const update = useCallback((fn: (current: Profile | null) => Profile | null) => {
    const next = fn(profileRef.current);
    profileRef.current = next;
    setProfile(next);
  }, []);

  const load = useCallback(async () => {
    try {
      const mine = await profileApi.getMyProfile();
      if (!mounted.current) return;
      confirmed.current = { ...(mine as unknown as Values) };
      update(() => mine);
      setStatus('ready');
    } catch {
      // A reload after an edit keeps showing what is already there.
      if (mounted.current) setStatus((current) => (current === 'ready' ? current : 'error'));
    }
  }, [update]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  const retry = useCallback(() => {
    setStatus('loading');
    return load();
  }, [load]);

  const begin = (patch: UpdateProfileData) => {
    for (const key of Object.keys(patch)) inFlight.current[key] = (inFlight.current[key] ?? 0) + 1;
  };

  /** One write settled: record what the server confirmed, and show the confirmed value of every key with nothing newer out. */
  const settle = useCallback(
    (patch: UpdateProfileData, accepted: boolean, response?: unknown) => {
      const values = patch as Values;
      const idle: Values = {};
      for (const key of Object.keys(patch)) {
        inFlight.current[key] = Math.max(0, (inFlight.current[key] ?? 1) - 1);
        if (accepted) confirmed.current[key] = confirmedValue(response, key, values[key]);
        if (inFlight.current[key] === 0) idle[key] = confirmed.current[key];
      }
      if (!mounted.current) return;
      if (accepted) setSavedCount((n) => n + 1);
      update((current) => (current ? ({ ...current, ...idle } as Profile) : current));
    },
    [update],
  );

  /** Saves the keys and shows them once the server accepted; rejects (draft kept) when it did not. */
  const save = useCallback(
    async (patch: UpdateProfileData) => {
      begin(patch);
      let response: unknown;
      try {
        response = await profileApi.updateProfile(patch);
      } catch (error) {
        settle(patch, false);
        throw error;
      }
      settle(patch, true, response);
    },
    [settle],
  );

  /**
   * For pickers: shows the choice at once, then saves; a failure puts the last confirmed values of
   * these keys back (unless a newer write is still out) and resolves false (the caller shows the error).
   */
  const saveOptimistic = useCallback(
    async (patch: UpdateProfileData): Promise<boolean> => {
      begin(patch);
      update((current) => (current ? { ...current, ...patch } : current));
      let response: unknown;
      try {
        response = await profileApi.updateProfile(patch);
      } catch {
        settle(patch, false);
        return false;
      }
      settle(patch, true, response);
      return true;
    },
    [settle, update],
  );

  return { profile, status, savedCount, retry, reload: load, save, saveOptimistic };
}
