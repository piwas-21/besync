import { useEffect, useState } from 'react';
import { profileApi } from '../../api/profile';
import { BUNDLED_PROFILE_OPTIONS } from './bundledOptions';
import type { ProfileOptions } from './types';

let cached: ProfileOptions | null = null;
let inFlight: Promise<ProfileOptions> | null = null;

const isUsable = (value: unknown): value is ProfileOptions => {
  const o = value as Partial<ProfileOptions> | null;
  return (
    !!o &&
    typeof o.version === 'string' &&
    !!o.enums &&
    Array.isArray(o.interests) &&
    Array.isArray(o.lookingFor) &&
    Array.isArray(o.values) &&
    Array.isArray(o.causes) &&
    Array.isArray(o.languages) &&
    !!o.limits
  );
};

/**
 * GET /profiles/options once per app run (the lists change only with a server deploy). A failure
 * or an unusable body falls back to the bundled copy and is retried on the next call.
 */
export function loadProfileOptions(): Promise<ProfileOptions> {
  if (cached) return Promise.resolve(cached);
  if (!inFlight) {
    inFlight = profileApi
      .getOptions()
      .then((options) => {
        if (!isUsable(options)) return BUNDLED_PROFILE_OPTIONS;
        cached = options;
        return options;
      })
      .catch(() => BUNDLED_PROFILE_OPTIONS)
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

/** Forgets the cached options. Tests only. */
export function resetProfileOptionsForTests(): void {
  cached = null;
  inFlight = null;
}

/** The option lists: the bundled copy right away, the server's as soon as it has loaded. */
export function useProfileOptions(): ProfileOptions {
  const [options, setOptions] = useState<ProfileOptions>(cached ?? BUNDLED_PROFILE_OPTIONS);
  useEffect(() => {
    let alive = true;
    void loadProfileOptions().then((next) => {
      if (alive) setOptions(next);
    });
    return () => {
      alive = false;
    };
  }, []);
  return options;
}
