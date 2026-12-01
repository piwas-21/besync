import { useEffect, useState } from 'react';
import { profileApi } from '../../../api/profile';
import { answeredPrefs } from './filterFields';
import type { PrefKey } from './types';

/**
 * The preferences the person answered on their own profile (the fairness rule). Read when the sheet
 * opens, so coming back from the editor shows the new answers. Null while unknown or when the
 * profile could not be read: then nothing is locked (a failed read must not hide a filter).
 */
export function useAnsweredPrefs(enabled: boolean): ReadonlySet<PrefKey> | null {
  const [answered, setAnswered] = useState<ReadonlySet<PrefKey> | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    profileApi
      .getMyProfile()
      .then((profile) => alive && setAnswered(answeredPrefs(profile)))
      .catch(() => alive && setAnswered(null));
    return () => {
      alive = false;
    };
  }, [enabled]);
  return answered;
}
