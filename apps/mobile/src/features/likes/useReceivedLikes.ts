/**
 * useReceivedLikes: the Likes tab data.
 *
 * - Always loads the summary first (GET /discovery/likes/received/summary): count and what was
 *   liked, never who. `identityVisible` false gives status 'free'.
 * - With a pass it loads the list (GET /discovery/likes/received); each like carries the liker's
 *   public details, so there are no per-person profile calls. A 403 PREMIUM_REQUIRED (a pass that
 *   just ended or is paused) falls back to the free view.
 * - My own profile is loaded once to say what was liked (my photo or prompt answer).
 * - Like back and "Not for me" are single-flight per row, remove the row when they land and tell
 *   the tab badge to refresh.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { discoveryApi } from '../../api/discover';
import { likesApi, type LikesSummary, type ReceivedLike } from '../../api/likes';
import { profileApi, type Profile } from '../../api/profile';
import { getApiErrorCode, isDailyLikesReached, isYourTurnLimit, PROFILE_PAUSED } from '../../api/apiError';
import { track } from '../../services/analytics';
import { notifyLikesChanged } from './useLikesCount';

const PREMIUM_REQUIRED = 'PREMIUM_REQUIRED';

export type LikesStatus = 'loading' | 'error' | 'free' | 'premium';

export type LikeBackOutcome =
  | { kind: 'match' }
  | { kind: 'sent' }
  | { kind: 'yourTurnLimit'; count: number; cap: number }
  | { kind: 'paused' }
  /** 429 DAILY_LIKES_REACHED: today's likes are used up (T-197). */
  | { kind: 'dailyLimit' }
  | { kind: 'unavailable' }
  | { kind: 'failed' }
  | { kind: 'busy' };

const statusOf = (err: unknown): number | undefined =>
  (err as { response?: { status?: number } } | null)?.response?.status;

const withoutUser = (likes: readonly ReceivedLike[], userId: string): readonly ReceivedLike[] =>
  likes.filter((l) => l.fromUserId !== userId);

export function useReceivedLikes() {
  const [status, setStatus] = useState<LikesStatus>('loading');
  const [summary, setSummary] = useState<LikesSummary | null>(null);
  const [likes, setLikes] = useState<readonly ReceivedLike[]>([]);
  const [myProfile, setMyProfile] = useState<Profile | null>(null);
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());

  const mounted = useRef(true);
  const busy = useRef<ReadonlySet<string>>(new Set());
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

  /** Loads (or refreshes) the summary and, with a pass, the list. */
  const reload = useCallback(async () => {
    const seq = ++reloadSeq.current;
    const stale = () => !mounted.current || seq !== reloadSeq.current;
    setStatus((prev) => (prev === 'free' || prev === 'premium' ? prev : 'loading'));
    // My profile only labels what was liked; without it the rows say "Liked your profile".
    profileApi
      .getMyProfile()
      .then((me) => !stale() && setMyProfile(me))
      .catch(() => undefined);
    try {
      const loaded = await likesApi.getSummary();
      if (stale()) return;
      setSummary(loaded);
      if (!loaded.identityVisible) {
        setLikes([]);
        setStatus('free');
        return;
      }
      try {
        const list = await likesApi.getReceived();
        if (stale()) return;
        setLikes(list);
        setStatus('premium');
      } catch (err) {
        if (stale()) return;
        if (statusOf(err) === 403 && getApiErrorCode(err) === PREMIUM_REQUIRED) {
          setLikes([]);
          setStatus('free');
          return;
        }
        throw err;
      }
    } catch {
      if (stale()) return;
      setLikes([]);
      setStatus('error');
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
            notifyLikesChanged();
            if (!result.isMatch) return { kind: 'sent' };
            track('match_created');
            return { kind: 'match' };
          } catch (err) {
            const limit = isYourTurnLimit(err);
            if (limit) return { kind: 'yourTurnLimit', ...limit };
            if (getApiErrorCode(err) === PROFILE_PAUSED) return { kind: 'paused' };
            if (isDailyLikesReached(err)) return { kind: 'dailyLimit' };
            if (statusOf(err) === 404) {
              if (mounted.current) removeUser(like.fromUserId);
              notifyLikesChanged();
              return { kind: 'unavailable' };
            }
            return { kind: 'failed' };
          }
        },
        { kind: 'busy' },
      ),
    [removeUser, singleFlight],
  );

  /** "Not for me": dismisses that like (the server then leaves it out of the count). True when it landed (the row is gone). */
  const pass = useCallback(
    (like: ReceivedLike): Promise<boolean> =>
      singleFlight<boolean>(
        like.id,
        async () => {
          try {
            await likesApi.dismiss(like.id);
            if (mounted.current) removeUser(like.fromUserId);
            notifyLikesChanged();
            return true;
          } catch {
            return false;
          }
        },
        true,
      ),
    [removeUser, singleFlight],
  );

  return { status, summary, likes, myProfile, busyIds, reload, likeBack, pass };
}
