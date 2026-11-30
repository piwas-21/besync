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

/**
 * The person's own profile for the editor, and per-field saves. Each save sends only the keys it is
 * given (PATCH /profiles/me); there is no screen-wide save.
 */
export function useProfileFields() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState<ProfileFieldsStatus>('loading');
  const mounted = useRef(true);
  const profileRef = useRef<Profile | null>(null);
  // Per key: the number of the latest write, so an older failure never undoes a newer write.
  const seq = useRef<Record<string, number>>({});
  const counter = useRef(0);

  const update = useCallback((fn: (current: Profile | null) => Profile | null) => {
    const next = fn(profileRef.current);
    profileRef.current = next;
    setProfile(next);
  }, []);

  const stamp = (patch: UpdateProfileData): number => {
    counter.current += 1;
    for (const key of Object.keys(patch)) seq.current[key] = counter.current;
    return counter.current;
  };

  const load = useCallback(async () => {
    try {
      const mine = await profileApi.getMyProfile();
      if (!mounted.current) return;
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

  /** Saves the keys and shows them once the server accepted; rejects (draft kept) when it did not. */
  const save = useCallback(
    async (patch: UpdateProfileData) => {
      await profileApi.updateProfile(patch);
      stamp(patch);
      if (mounted.current) update((current) => (current ? { ...current, ...patch } : current));
    },
    [update],
  );

  /**
   * For pickers: shows the choice at once, then saves; a failure puts the old values of these keys
   * back (unless a newer write touched them) and resolves false (the caller shows the error).
   */
  const saveOptimistic = useCallback(
    async (patch: UpdateProfileData): Promise<boolean> => {
      const before = profileRef.current as unknown as Record<string, unknown> | null;
      const previous: Record<string, unknown> = {};
      for (const key of Object.keys(patch)) previous[key] = before?.[key];
      const mine = stamp(patch);
      update((current) => (current ? { ...current, ...patch } : current));
      try {
        await profileApi.updateProfile(patch);
        return true;
      } catch {
        if (mounted.current) {
          const restore: Record<string, unknown> = {};
          for (const key of Object.keys(patch)) if (seq.current[key] === mine) restore[key] = previous[key];
          update((current) => (current ? ({ ...current, ...restore } as Profile) : current));
        }
        return false;
      }
    },
    [update],
  );

  return { profile, status, retry, reload: load, save, saveOptimistic };
}
