/**
 * useViewerContext
 * The few public facts about the signed-in person that "Why you two" compares with another
 * profile. Best effort: without them the card simply stays hidden.
 */

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { profileApi, type Profile } from '../../api/profile';
import type { WhyMe } from './whyYouTwo';

export function useViewerContext(): WhyMe | null {
  const { user } = useAuth();
  const [mine, setMine] = useState<Profile | null>(null);

  useEffect(() => {
    let active = true;
    profileApi
      .getMyProfile()
      .then((profile) => {
        if (active) setMine(profile);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const verified = !!(user?.photoVerified || user?.soulIdVerified);
  return useMemo(
    () =>
      mine
        ? {
            datingMode: mine.datingMode ?? null,
            verified,
            promptQuestionIds: (mine.prompts ?? []).map((p) => p.prompt.id),
          }
        : null,
    [mine, verified],
  );
}
