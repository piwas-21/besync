/**
 * useReceivedLikes: the people who liked you (GET /discovery/likes/received, Premium only).
 *
 * - 403 PREMIUM_REQUIRED (no pass, or a paused one) gives status 'locked': no count, no data.
 * - The list has user ids only, so each row loads its public profile lazily (when the row is
 *   drawn), at most 4 requests at a time. A 404 (blocked, paused or deleted) drops the row.
 * - My own profile is loaded once to say what was liked (my photo or prompt answer).
 * - Like back and "Not for me" are single-flight per row and remove the row when they land.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { discoveryApi, type ReceivedLike } from '../../api/discover';
import { profileApi, type Profile, type PublicProfile } from '../../api/profile';
import { getApiErrorCode, isYourTurnLimit, PROFILE_PAUSED } from '../../api/apiError';
import { track } from '../../services/analytics';

export const PROFILE_CONCURRENCY = 4;
const PREMIUM_REQUIRED = 'PREMIUM_REQUIRED';

export type LikesStatus = 'loading' | 'locked' | 'error' | 'ready';
/** A loaded liker, or 'failed' when the profile could not be fetched (the row stays, unnamed). */
export type Liker = PublicProfile | 'failed';

export type LikeBackOutcome =
  | { kind: 'match' }
  | { kind: 'sent' }
  | { kind: 'yourTurnLimit'; count: number; cap: number }
  | { kind: 'paused' }
  | { kind: 'unavailable' }
  | { kind: 'failed' }
  | { kind: 'busy' };

const statusOf = (err: unknown): number | undefined =>
  (err as { response?: { status?: number } } | null)?.response?.status;

const withoutUser = (likes: readonly ReceivedLike[], userId: string): readonly ReceivedLike[] =>
  likes.filter((l) => l.fromUserId !== userId);

export function useReceivedLikes() {
  const [status, setStatus] = useState<LikesStatus>('loading');
  const [likes, setLikes] = useState<readonly ReceivedLike[]>([]);
  const [likers, setLikers] = useState<Readonly<Record<string, Liker>>>({});
  const [myProfile, setMyProfile] = useState<Profile | null>(null);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());

  const mounted = useRef(true);
  const requested = useRef<ReadonlySet<string>>(new Set());
  const queue = useRef<readonly string[]>([]);
  const inFlight = useRef(0);
  const busy = useRef<ReadonlySet<string>>(new Set());
  /** Profiles that failed to load (not 404): asked again after the next list load. */
  const failed = useRef<ReadonlySet<string>>(new Set());
  /** Ids loaded successfully, and ids with a request running (so a reload never repeats them). */
  const loadedIds = useRef<ReadonlySet<string>>(new Set());
  const loadingIds = useRef<ReadonlySet<string>>(new Set());
  /** Sequence of the latest reload: older responses are ignored. */
  const reloadSeq = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const removeUser = useCallback((userId: string) => {
    setLikes((prev) => withoutUser(prev, userId));
  }, []);

  const pump = useCallback(() => {
    while (inFlight.current < PROFILE_CONCURRENCY && queue.current.length > 0) {
      const [userId, ...rest] = queue.current;
      queue.current = rest;
      inFlight.current += 1;
      loadingIds.current = new Set([...loadingIds.current, userId]);
      profileApi
        .getProfile(userId)
        .then((profile) => {
          if (!mounted.current) return;
          loadedIds.current = new Set([...loadedIds.current, userId]);
          setLikers((prev) => ({ ...prev, [userId]: profile }));
        })
        .catch((err: unknown) => {
          if (!mounted.current) return;
          if (statusOf(err) === 404) {
            removeUser(userId);
            return;
          }
          failed.current = new Set([...failed.current, userId]);
          setLikers((prev) => ({ ...prev, [userId]: 'failed' }));
        })
        .finally(() => {
          inFlight.current -= 1;
          loadingIds.current = new Set([...loadingIds.current].filter((id) => id !== userId));
          pump();
        });
    }
  }, [removeUser]);

  /** Queue profiles to load (each user once per list load); rows call this when they are drawn. */
  const requestProfiles = useCallback(
    (userIds: readonly string[]) => {
      const fresh = userIds.filter((id, i) => !requested.current.has(id) && userIds.indexOf(id) === i);
      if (fresh.length === 0) return;
      requested.current = new Set([...requested.current, ...fresh]);
      queue.current = [...queue.current, ...fresh];
      pump();
    },
    [pump],
  );

  /** Loads (or refreshes) the list. Loaded profiles are kept; failed ones are asked for again. */
  const reload = useCallback(async () => {
    const seq = ++reloadSeq.current;
    setStatus((prev) => (prev === 'ready' ? prev : 'loading'));
    // My profile only labels what was liked; without it the rows say "Liked your profile".
    profileApi
      .getMyProfile()
      .then((me) => mounted.current && seq === reloadSeq.current && setMyProfile(me))
      .catch(() => undefined);
    try {
      const list = await discoveryApi.getReceivedLikes();
      if (!mounted.current || seq !== reloadSeq.current) return;
      // A row whose profile failed goes back to "not loaded", so it requests it again when drawn.
      const retry = failed.current;
      failed.current = new Set();
      // Also forget users that have no profile (dropped on a 404): if listed again they load again.
      const queued = new Set(queue.current);
      requested.current = new Set(
        [...requested.current].filter(
          (id) => !retry.has(id) && (loadedIds.current.has(id) || loadingIds.current.has(id) || queued.has(id)),
        ),
      );
      loadedIds.current = new Set([...loadedIds.current].filter((id) => !retry.has(id)));
      setLikers((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => !retry.has(id))));
      setLikes(list);
      setStatus('ready');
    } catch (err) {
      if (!mounted.current || seq !== reloadSeq.current) return;
      const locked = statusOf(err) === 403 && getApiErrorCode(err) === PREMIUM_REQUIRED;
      setLikes([]);
      setStatus(locked ? 'locked' : 'error');
    }
  }, []);

  /** Runs `task` once per like at a time; a second tap while it runs is ignored. */
  const singleFlight = useCallback(async <T>(likeId: string, task: () => Promise<T>, busyValue: T): Promise<T> => {
    if (busy.current.has(likeId)) return busyValue;
    busy.current = new Set([...busy.current, likeId]);
    setBusyIds(busy.current);
    try {
      return await task();
    } finally {
      busy.current = new Set([...busy.current].filter((id) => id !== likeId));
      if (mounted.current) setBusyIds(busy.current);
    }
  }, []);

  const likeBack = useCallback(
    (like: ReceivedLike): Promise<LikeBackOutcome> =>
      singleFlight<LikeBackOutcome>(
        like.id,
        async () => {
          try {
            const result = await discoveryApi.like(like.fromUserId);
            if (mounted.current) removeUser(like.fromUserId);
            if (!result.isMatch) return { kind: 'sent' };
            track('match_created');
            return { kind: 'match' };
          } catch (err) {
            const limit = isYourTurnLimit(err);
            if (limit) return { kind: 'yourTurnLimit', ...limit };
            if (getApiErrorCode(err) === PROFILE_PAUSED) return { kind: 'paused' };
            if (statusOf(err) === 404) {
              if (mounted.current) removeUser(like.fromUserId);
              return { kind: 'unavailable' };
            }
            return { kind: 'failed' };
          }
        },
        { kind: 'busy' },
      ),
    [removeUser, singleFlight],
  );

  /** "Not for me": a pass on that person. True when it landed (the row is gone). */
  const pass = useCallback(
    (like: ReceivedLike): Promise<boolean> =>
      singleFlight<boolean>(
        like.id,
        async () => {
          try {
            await discoveryApi.pass(like.fromUserId);
            if (mounted.current) removeUser(like.fromUserId);
            return true;
          } catch {
            return false;
          }
        },
        true,
      ),
    [removeUser, singleFlight],
  );

  return { status, likes, likers, myProfile, busyIds, reload, requestProfiles, likeBack, pass };
}
