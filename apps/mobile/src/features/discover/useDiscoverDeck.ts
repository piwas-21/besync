/**
 * useDiscoverDeck
 * The feed as a queue of stories: the current card, the public profile behind it (prompts, voice,
 * photo ids), a prefetch of the next card, and like / pass with the errors the screen must handle.
 */

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { discoveryApi, type DiscoveryProfile, type FeedFilterParams, type LikeContent } from '../../api/discover';
import { prefetchPhotos } from './prefetchPhotos';
import { orderPhotos } from './storyModel';
import { profileApi } from '../../api/profile';
import { isDailyLikesReached, isProfilePaused, isYourTurnLimit } from '../../api/apiError';
import { haptics } from '../../design/haptics';
import { track } from '../../services/analytics';
import { subscribeUserBlocked } from '../../services/safetyEvents';
import {
  deckReducer,
  initialDeckState,
  isDeckDone,
  statusOf,
  type Detail,
  type LikeOutcome,
  type MatchInfo,
} from './deckState';
import { useDeckUndo } from './useDeckUndo';

export type { LikeOutcome, MatchInfo, UndoOutcome } from './deckState';

/** How many cards after the current one get their first photo fetched ahead of time. */
const PREFETCH_AHEAD = 2;

export interface DeckOptions {
  /** The person's own filters, sent with every feed call; a change of value refetches the feed. */
  filters?: FeedFilterParams;
  /** False until the saved filters are read, so the first feed call already carries them. */
  ready?: boolean;
}

export function useDiscoverDeck({ filters, ready = true }: DeckOptions = {}) {
  const [state, dispatch] = useReducer(deckReducer, initialDeckState);
  const [details, setDetails] = useState<Readonly<Record<string, Detail>>>({});
  const [match, setMatch] = useState<MatchInfo | null>(null);
  const requested = useRef<Set<string>>(new Set());
  const mounted = useRef(true);
  const { canUndo, pass, undo, endUndo, forgetBlocked } = useDeckUndo(dispatch, mounted);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // A new filter value gives a new `load` (and so a refetch); the call itself reads the latest filters.
  const filtersKey = JSON.stringify(filters ?? {});
  const latestRequest = useRef(0);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  const load = useCallback(async () => {
    const request = ++latestRequest.current;
    dispatch({ type: 'loading' });
    try {
      const feed = await discoveryApi.getFeed(filtersRef.current);
      // An older request (apply, then a quick reset) must not overwrite the newest answer.
      if (!mounted.current || request !== latestRequest.current) return;
      requested.current = new Set();
      setDetails({});
      dispatch({
        type: 'loaded',
        queue: feed.profiles,
        remainingPicks: feed.remainingPicks,
        dailyLimit: feed.dailyLimit,
        filters: feed.filters,
      });
    } catch {
      if (mounted.current && request === latestRequest.current) dispatch({ type: 'failed' });
    }
  }, [filtersKey]);

  useEffect(() => {
    if (ready) void load();
  }, [load, ready]);

  const fetchDetail = useCallback((id: string) => {
    if (requested.current.has(id)) return;
    requested.current.add(id);
    profileApi
      .getProfile(id)
      .then((detail) => {
        if (mounted.current) setDetails((prev) => ({ ...prev, [id]: detail }));
      })
      .catch((err) => {
        if (!mounted.current) return;
        // Blocked or inactive: nobody to show. Any other failure keeps the card with feed data only.
        if (statusOf(err) === 404) dispatch({ type: 'remove', id });
        else setDetails((prev) => ({ ...prev, [id]: 'failed' }));
      });
  }, []);

  const current = state.queue[0] ?? null;
  const next = state.queue[1] ?? null;
  const currentId = current?.id;
  const nextId = next?.id;

  useEffect(() => {
    if (currentId) fetchDetail(currentId);
    if (nextId) fetchDetail(nextId);
  }, [currentId, nextId, fetchDetail]);

  const removeProfile = useCallback((id: string) => dispatch({ type: 'remove', id }), []);

  // Blocked or reported elsewhere (public profile, chat): drop that person from the deck.
  useEffect(
    () =>
      subscribeUserBlocked((id) => {
        removeProfile(id);
        forgetBlocked(id);
      }),
    [removeProfile, forgetBlocked],
  );

  // The next two cards' first photos are fetched while this one is read, so a pass never waits on one.
  const prefetchKey = state.queue
    .slice(1, 1 + PREFETCH_AHEAD)
    .map((p) => orderPhotos(p.photos)[0]?.url ?? '')
    .join('|');
  useEffect(() => {
    prefetchPhotos(prefetchKey.split('|'));
  }, [prefetchKey]);

  const dismissMatch = useCallback(() => setMatch(null), []);

  const like = useCallback(async (profile: DiscoveryProfile, content?: LikeContent): Promise<LikeOutcome> => {
    try {
      const result = await discoveryApi.like(profile.id, content);
      if (result.isMatch) {
        track('match_created');
        haptics.success();
        if (mounted.current) {
          setMatch({
            userId: profile.id,
            name: profile.displayName,
            photoUrl: orderPhotos(profile.photos)[0]?.url ?? null,
            ...(result.matchId ? { matchId: result.matchId } : {}),
            ...(result.openingContext ? { openingContext: result.openingContext } : {}),
          });
        }
      }
      // A like ends the undoable pass (the server clears it too).
      endUndo();
      if (mounted.current) dispatch({ type: 'advance', id: profile.id, spentPick: true });
      return { kind: 'sent', isMatch: result.isMatch };
    } catch (err) {
      const limit = isYourTurnLimit(err);
      if (limit) return { kind: 'yourTurnLimit', ...limit };
      if (isProfilePaused(err)) return { kind: 'paused' };
      if (isDailyLikesReached(err)) {
        // The server's count wins over ours (another device, an older feed): show "today's set".
        if (mounted.current) dispatch({ type: 'limitReached' });
        return { kind: 'dailyLimit' };
      }
      if (statusOf(err) === 404) {
        if (mounted.current) dispatch({ type: 'remove', id: profile.id });
        return { kind: 'unavailable' };
      }
      return { kind: 'failed' };
    }
  }, [endUndo]);

  const currentDetail = currentId ? details[currentId] : undefined;

  return {
    status: state.status,
    current,
    detail: currentDetail && currentDetail !== 'failed' ? currentDetail : null,
    detailLoading: !!currentId && currentDetail === undefined,
    remainingPicks: state.remainingPicks,
    dailyLimit: state.dailyLimit,
    feedFilters: state.filters,
    seen: state.seen,
    done: isDeckDone(state),
    match,
    dismissMatch,
    reload: load,
    like,
    pass,
    undo,
    canUndo,
    removeProfile,
  };
}
