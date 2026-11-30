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

  const load = useCallback(async () => {
    try {
      const mine = await profileApi.getMyProfile();
      if (!mounted.current) return;
      setProfile(mine);
      setStatus('ready');
    } catch {
      // A reload after an edit keeps showing what is already there.
      if (mounted.current) setStatus((current) => (current === 'ready' ? current : 'error'));
    }
  }, []);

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
  const save = useCallback(async (patch: UpdateProfileData) => {
    await profileApi.updateProfile(patch);
    if (mounted.current) setProfile((current) => (current ? { ...current, ...patch } : current));
  }, []);

  /**
   * For pickers: shows the choice at once, then saves; a failure puts the old value back and
   * resolves false (the caller shows the error).
   */
  const saveOptimistic = useCallback(async (patch: UpdateProfileData): Promise<boolean> => {
    let previous: Profile | null = null;
    setProfile((current) => {
      previous = current;
      return current ? { ...current, ...patch } : current;
    });
    try {
      await profileApi.updateProfile(patch);
      return true;
    } catch {
      if (mounted.current) setProfile(previous);
      return false;
    }
  }, []);

  return { profile, status, retry, reload: load, save, saveOptimistic };
}
