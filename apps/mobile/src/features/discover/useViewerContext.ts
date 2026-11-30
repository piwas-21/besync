/**
 * useViewerContext / useViewer
 * The few public facts about the signed-in person that "Why you two" compares with another
 * profile, and their profile completeness (T-116) from the same fetch. Best effort: without
 * them the card and the nudge simply stay hidden.
 */

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { profileApi, type CompletenessData, type Profile } from '../../api/profile';
import type { WhyMe } from './whyYouTwo';

export interface Viewer {
  context: WhyMe | null;
  completeness: CompletenessData | null;
}

export function useViewerContext(): WhyMe | null {
  return useViewer().context;
}

export function useViewer(): Viewer {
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
    () => ({
      context: mine
        ? {
            datingMode: mine.datingMode ?? null,
            verified,
            promptQuestionIds: (mine.prompts ?? []).map((p) => p.prompt.id),
          }
        : null,
      completeness: mine?.completeness ?? null,
    }),
    [mine, verified],
  );
}
