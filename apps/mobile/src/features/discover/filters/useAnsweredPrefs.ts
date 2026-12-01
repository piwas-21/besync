import { useEffect, useState } from 'react';
import { profileApi } from '../../../api/profile';
import { answeredPrefs } from './filterFields';
import type { PrefKey } from './types';

/** What is offered without an answer of one's own: the intention every profile has, and verified. */
const ALWAYS_OFFERED: ReadonlySet<PrefKey> = new Set<PrefKey>(['intentions', 'verified']);

/**
 * The preferences the person answered on their own profile (the fairness rule). Read when the sheet
 * opens, so coming back from the editor shows the new answers. Null only while the profile is being
 * read. When it cannot be read the rows fail closed (locked, "Add yours first"): the server ignores
 * filters on unanswered fields anyway, so offering them would be a promise it does not keep.
 */
export function useAnsweredPrefs(enabled: boolean): ReadonlySet<PrefKey> | null {
  const [answered, setAnswered] = useState<ReadonlySet<PrefKey> | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    profileApi
      .getMyProfile()
      .then((profile) => alive && setAnswered(answeredPrefs(profile)))
      .catch(() => alive && setAnswered(ALWAYS_OFFERED));
    return () => {
      alive = false;
    };
  }, [enabled]);
  return answered;
}
