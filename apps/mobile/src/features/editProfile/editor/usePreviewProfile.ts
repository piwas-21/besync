import { useCallback, useEffect, useRef, useState } from 'react';
import { profileApi } from '../../../api';
import { toPublicStoryProfile, type StoryProfile } from '../../discover/storyModel';

export type PreviewStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * The person's own public profile (GET /profiles/:ownUserId, which the server allows for yourself),
 * as the story model. It loads when the Preview tab is open and the copy is older than `version`
 * (the editor's count of accepted saves), so an edit shows up and an untouched profile is not
 * fetched again. A copy that is on screen stays until the new one arrives.
 */
export function usePreviewProfile(userId: string | undefined, version: number, active: boolean) {
  const [story, setStory] = useState<StoryProfile | null>(null);
  const [status, setStatus] = useState<PreviewStatus>('idle');
  const loadedFor = useRef<number | null>(null);
  const latestRequest = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(
    async (forVersion: number) => {
      if (!userId) {
        setStatus('error');
        return;
      }
      latestRequest.current += 1;
      const mine = latestRequest.current;
      setStatus('loading');
      try {
        const profile = await profileApi.getProfile(userId);
        if (!mounted.current || mine !== latestRequest.current) return;
        setStory(toPublicStoryProfile(profile));
        loadedFor.current = forVersion;
        setStatus('ready');
      } catch {
        if (mounted.current && mine === latestRequest.current) setStatus('error');
      }
    },
    [userId],
  );

  useEffect(() => {
    if (active && loadedFor.current !== version) void load(version);
  }, [active, version, load]);

  const retry = useCallback(() => load(version), [load, version]);

  return { story, status, retry };
}
