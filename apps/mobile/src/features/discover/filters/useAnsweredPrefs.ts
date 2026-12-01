import { useEffect, useState } from 'react';
import { profileApi } from '../../../api/profile';
import { answeredPrefs, hiddenPrefs } from './filterFields';
import type { PrefKey } from './types';

/** What is offered without an answer of one's own: the intention every profile has, and verified. */
const ALWAYS_OFFERED: ReadonlySet<PrefKey> = new Set<PrefKey>(['intentions', 'verified']);

/**
 * The preferences the person answered on their own profile (the fairness rule). Read when the sheet
 * opens, so coming back from the editor shows the new answers. Null only while the profile is being
 * read. When it cannot be read the rows fail closed (locked, "Add yours first"): the server ignores
 * filters on unanswered fields anyway, so offering them would be a promise it does not keep.
 */
export interface PrefAnswers {
  /** Answered and shown: the preference is offered. */
  answered: ReadonlySet<PrefKey>;
  /** Answered but hidden from other people: "Show it on your profile first". */
  hidden: ReadonlySet<PrefKey>;
}

export function useAnsweredPrefs(enabled: boolean): PrefAnswers | null {
  const [answered, setAnswered] = useState<PrefAnswers | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    profileApi
      .getMyProfile()
      .then((profile) => alive && setAnswered({ answered: answeredPrefs(profile), hidden: hiddenPrefs(profile) }))
      .catch(() => alive && setAnswered({ answered: ALWAYS_OFFERED, hidden: new Set() }));
    return () => {
      alive = false;
    };
  }, [enabled]);
  return answered;
}
