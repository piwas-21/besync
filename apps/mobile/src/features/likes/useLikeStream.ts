/**
 * useLikeStream: the free Likes view, one person at a time (T-221).
 *
 * GET /discovery/likes/received/next returns the next like (comments first, then newest) with the
 * person, the liked item and the comment, plus how many are waiting. Like back and "Not for me"
 * are single-flight; when one lands the next like is fetched. A like back spends no daily like.
 * `seenAny` is true once the user has dealt with a like this session (it picks the end-state
 * words: "all caught up" instead of "no likes yet").
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { likesApi, type ReceivedLike } from '../../api/likes';
import { track } from '../../services/analytics';
import { notifyLikesChanged } from './useLikesCount';
import { outcomeFromError, type LikeBackOutcome } from './likeBackOutcome';

export type LikeStreamStatus = 'loading' | 'error' | 'ready';

export function useLikeStream() {
  const [status, setStatus] = useState<LikeStreamStatus>('loading');
  const [like, setLike] = useState<ReceivedLike | null>(null);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [seenAny, setSeenAny] = useState(false);

  const mounted = useRef(true);
  const busyRef = useRef(false);
  /** Sequence of the latest load: older responses are ignored. */
  const seq = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async (): Promise<void> => {
    const mine = ++seq.current;
    try {
      const next = await likesApi.getNext();
      if (!mounted.current || mine !== seq.current) return;
      setLike(next.like);
      setCount(next.count);
      setStatus('ready');
    } catch {
      if (!mounted.current || mine !== seq.current) return;
      setStatus((prev) => (prev === 'ready' ? prev : 'error'));
    }
  }, []);

  /** Runs one action at a time; a second tap while it runs is ignored. */
  const exclusive = useCallback(async <T>(task: () => Promise<T>, busyValue: T): Promise<T> => {
    if (busyRef.current) return busyValue;
    busyRef.current = true;
    setBusy(true);
    try {
      return await task();
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  }, []);

  const likeBack = useCallback(
    (current: ReceivedLike): Promise<LikeBackOutcome> =>
      exclusive<LikeBackOutcome>(
        async () => {
          try {
            const result = await likesApi.likeBack(current.id);
            notifyLikesChanged();
            if (mounted.current) setSeenAny(true);
            if (result.isMatch) track('match_created');
            await load();
            return result.isMatch ? { kind: 'match' } : { kind: 'sent' };
          } catch (err) {
            const outcome = outcomeFromError(err);
            if (outcome.kind === 'unavailable') {
              notifyLikesChanged();
              await load();
            }
            return outcome;
          }
        },
        { kind: 'busy' },
      ),
    [exclusive, load],
  );

  /** "Not for me": dismisses the like (nobody is told) and moves on. True when it landed. */
  const pass = useCallback(
    (current: ReceivedLike): Promise<boolean> =>
      exclusive<boolean>(async () => {
        try {
          await likesApi.dismiss(current.id);
        } catch {
          return false;
        }
        notifyLikesChanged();
        if (mounted.current) setSeenAny(true);
        await load();
        return true;
      }, true),
    [exclusive, load],
  );

  return { status, like, count, busy, seenAny, load, likeBack, pass };
}
