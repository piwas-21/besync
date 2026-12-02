/**
 * useDiscoverDeck
 * The feed as a queue of stories: the current card, the public profile behind it (prompts, voice,
 * photo ids), a prefetch of the next card, and like / pass with the errors the screen must handle.
 */

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import {
  NOTHING_TO_UNDO,
  UNDO_UNAVAILABLE,
  discoveryApi,
  type DiscoveryProfile,
  type FeedFilterParams,
  type FeedFiltersView,
  type LikeContent,
  type OpeningContext,
} from '../../api/discover';
import { prefetchPhotos } from './prefetchPhotos';
import { orderPhotos } from './storyModel';
import { profileApi, type PublicProfile } from '../../api/profile';
import { getApiErrorCode, isDailyLikesReached, isProfilePaused, isYourTurnLimit } from '../../api/apiError';
import { haptics } from '../../design/haptics';
import { track } from '../../services/analytics';
import { subscribeUserBlocked } from '../../services/safetyEvents';

/** How many cards after the current one get their first photo fetched ahead of time. */
const PREFETCH_AHEAD = 2;

/** The match the person is looking at (T-218): who, and what the like was about. */
export interface MatchInfo {
  userId: string;
  name: string;
  /** Their first photo. */
  photoUrl: string | null;
  matchId?: string;
  /** The liked item and the comment, from either of the two likes. */
  openingContext?: OpeningContext;
}

type Detail = PublicProfile | 'failed';

interface DeckState {
  status: 'loading' | 'error' | 'ready';
  /** Cards still to see; the first one is on screen. */
  queue: readonly DiscoveryProfile[];
  /** Cards already passed or liked in this feed. */
  seen: number;
  remainingPicks: number;
  dailyLimit: number;
  /** The filters the server applied (T-118); undefined on an older server. */
  filters?: FeedFiltersView;
  /**
   * A pass was just taken back (T-170): the restored card (this id) is shown even when no picks are left
   * (Undo neither spends nor refunds a pick). Only while it is still on top: once it is gone (passed,
   * liked, removed) or a new feed loads, 0 picks mean done again.
   */
  restoredId: string | null;
}

type DeckAction =
  | { type: 'loading' }
  | { type: 'failed' }
  | {
      type: 'loaded';
      queue: readonly DiscoveryProfile[];
      remainingPicks: number;
      dailyLimit: number;
      filters?: FeedFiltersView;
    }
  | { type: 'advance'; id: string; spentPick: boolean }
  | { type: 'remove'; id: string }
  /** The server says today's picks are used up (429 DAILY_LIKES_REACHED): the deck is done (T-197). */
  | { type: 'limitReached' }
  /** Put a passed card back on top (T-120). A card already in the queue is moved, not duplicated. */
  | { type: 'restore'; profile: DiscoveryProfile };

const initialState: DeckState = {
  status: 'loading',
  queue: [],
  seen: 0,
  remainingPicks: 0,
  dailyLimit: 0,
  restoredId: null,
};

function reducer(state: DeckState, action: DeckAction): DeckState {
  switch (action.type) {
    case 'loading':
      return { ...state, status: 'loading' };
    case 'failed':
      return { ...state, status: 'error' };
    case 'loaded':
      return {
        status: 'ready',
        queue: action.queue,
        seen: 0,
        remainingPicks: action.remainingPicks,
        dailyLimit: action.dailyLimit,
        filters: action.filters,
        restoredId: null,
      };
    case 'advance':
      return {
        ...state,
        queue: state.queue.filter((p) => p.id !== action.id),
        seen: state.seen + 1,
        restoredId: null,
        remainingPicks: action.spentPick ? Math.max(0, state.remainingPicks - 1) : state.remainingPicks,
      };
    case 'remove':
      return { ...state, queue: state.queue.filter((p) => p.id !== action.id) };
    case 'limitReached':
      // Zero picks and no restored card on top: `done` is true, so the "That's today's set" state shows.
      return { ...state, remainingPicks: 0, restoredId: null };
    case 'restore': {
      const others = state.queue.filter((p) => p.id !== action.profile.id);
      const wasQueued = others.length !== state.queue.length;
      return {
        ...state,
        queue: [action.profile, ...others],
        restoredId: action.profile.id,
        // The card was counted as seen when it was passed; a moved duplicate never was.
        seen: wasQueued ? state.seen : Math.max(0, state.seen - 1),
      };
    }
  }
}

export type LikeOutcome =
  | { kind: 'sent'; isMatch: boolean }
  | { kind: 'yourTurnLimit'; count: number; cap: number }
  /** 409 PROFILE_PAUSED: your own profile is paused; the card stays where it is. */
  | { kind: 'paused' }
  /** 429 DAILY_LIKES_REACHED: no picks left today; the deck is now done (T-197). */
  | { kind: 'dailyLimit' }
  | { kind: 'unavailable' }
  | { kind: 'failed' };

export type UndoOutcome =
  | { kind: 'restored' }
  /** Nothing to take back, or that person can no longer be shown: the button goes away. */
  | { kind: 'unavailable' }
  | { kind: 'failed' }
  /** A tap while the previous undo is still in flight. */
  | { kind: 'busy' };

const statusOf = (err: unknown): number | undefined =>
  (err as { response?: { status?: number } })?.response?.status;

export interface DeckOptions {
  /** The person's own filters, sent with every feed call; a change of value refetches the feed. */
  filters?: FeedFilterParams;
  /** False until the saved filters are read, so the first feed call already carries them. */
  ready?: boolean;
}

export function useDiscoverDeck({ filters, ready = true }: DeckOptions = {}) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [details, setDetails] = useState<Readonly<Record<string, Detail>>>({});
  const [match, setMatch] = useState<MatchInfo | null>(null);
  const requested = useRef<Set<string>>(new Set());
  const mounted = useRef(true);
  const [canUndo, setCanUndo] = useState(false);
  /** Who the undoable pass was on, to drop the button when that person is blocked. */
  const lastPassedId = useRef<string | null>(null);
  /** The in-flight pass call: an undo waits for it so the server has the pass first. */
  const pendingPass = useRef<Promise<unknown>>(Promise.resolve());
  const undoing = useRef(false);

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
        // A blocked or reported person can never come back, so there is nothing left to undo.
        if (lastPassedId.current === null || lastPassedId.current === id) {
          lastPassedId.current = null;
          setCanUndo(false);
        }
      }),
    [removeProfile],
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

  const pass = useCallback((profile: DiscoveryProfile) => {
    dispatch({ type: 'advance', id: profile.id, spentPick: false });
    lastPassedId.current = profile.id;
    setCanUndo(true);
    pendingPass.current = discoveryApi.pass(profile.id).catch(() => undefined);
  }, []);

  const undo = useCallback(async (): Promise<UndoOutcome> => {
    if (undoing.current) return { kind: 'busy' };
    undoing.current = true;
    try {
      await pendingPass.current;
      const profile = await discoveryApi.undoPass();
      if (mounted.current) {
        dispatch({ type: 'restore', profile });
        setCanUndo(false);
      }
      lastPassedId.current = null;
      return { kind: 'restored' };
    } catch (err) {
      const code = getApiErrorCode(err);
      if (code === NOTHING_TO_UNDO || code === UNDO_UNAVAILABLE) {
        lastPassedId.current = null;
        if (mounted.current) setCanUndo(false);
        return { kind: 'unavailable' };
      }
      return { kind: 'failed' };
    } finally {
      undoing.current = false;
    }
  }, []);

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
      lastPassedId.current = null;
      if (mounted.current) {
        setCanUndo(false);
        dispatch({ type: 'advance', id: profile.id, spentPick: true });
      }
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
  }, []);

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
    done: state.status === 'ready' && (state.queue.length === 0 || (state.remainingPicks <= 0 && state.queue[0]?.id !== state.restoredId)),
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
