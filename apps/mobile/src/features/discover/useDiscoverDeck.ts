/**
 * useDiscoverDeck
 * The feed as a queue of stories: the current card, the public profile behind it (prompts, voice,
 * photo ids), a prefetch of the next card, and like / pass with the errors the screen must handle.
 */

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { discoveryApi, type DiscoveryProfile, type LikeContent } from '../../api/discover';
import { profileApi, type PublicProfile } from '../../api/profile';
import { isProfilePaused, isYourTurnLimit } from '../../api/apiError';
import { track } from '../../services/analytics';
import { subscribeUserBlocked } from '../../services/safetyEvents';

const MATCH_BANNER_MS = 3000;

type Detail = PublicProfile | 'failed';

interface DeckState {
  status: 'loading' | 'error' | 'ready';
  /** Cards still to see; the first one is on screen. */
  queue: readonly DiscoveryProfile[];
  /** Cards already passed or liked in this feed. */
  seen: number;
  remainingPicks: number;
  dailyLimit: number;
}

type DeckAction =
  | { type: 'loading' }
  | { type: 'failed' }
  | { type: 'loaded'; queue: readonly DiscoveryProfile[]; remainingPicks: number; dailyLimit: number }
  | { type: 'advance'; id: string; spentPick: boolean }
  | { type: 'remove'; id: string };

const initialState: DeckState = { status: 'loading', queue: [], seen: 0, remainingPicks: 0, dailyLimit: 0 };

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
      };
    case 'advance':
      return {
        ...state,
        queue: state.queue.filter((p) => p.id !== action.id),
        seen: state.seen + 1,
        remainingPicks: action.spentPick ? Math.max(0, state.remainingPicks - 1) : state.remainingPicks,
      };
    case 'remove':
      return { ...state, queue: state.queue.filter((p) => p.id !== action.id) };
  }
}

export type LikeOutcome =
  | { kind: 'sent'; isMatch: boolean }
  | { kind: 'yourTurnLimit'; count: number; cap: number }
  /** 409 PROFILE_PAUSED: your own profile is paused; the card stays where it is. */
  | { kind: 'paused' }
  | { kind: 'unavailable' }
  | { kind: 'failed' };

const statusOf = (err: unknown): number | undefined =>
  (err as { response?: { status?: number } })?.response?.status;

export function useDiscoverDeck() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [details, setDetails] = useState<Readonly<Record<string, Detail>>>({});
  const [matchName, setMatchName] = useState<string | null>(null);
  const requested = useRef<Set<string>>(new Set());
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    dispatch({ type: 'loading' });
    try {
      const feed = await discoveryApi.getFeed();
      if (!mounted.current) return;
      requested.current = new Set();
      setDetails({});
      dispatch({
        type: 'loaded',
        queue: feed.profiles,
        remainingPicks: feed.remainingPicks,
        dailyLimit: feed.dailyLimit,
      });
    } catch {
      if (mounted.current) dispatch({ type: 'failed' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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
  useEffect(() => subscribeUserBlocked(removeProfile), [removeProfile]);

  useEffect(() => {
    if (!matchName) return undefined;
    const timer = setTimeout(() => setMatchName(null), MATCH_BANNER_MS);
    return () => clearTimeout(timer);
  }, [matchName]);

  const pass = useCallback((profile: DiscoveryProfile) => {
    dispatch({ type: 'advance', id: profile.id, spentPick: false });
    discoveryApi.pass(profile.id).catch(() => undefined);
  }, []);

  const like = useCallback(async (profile: DiscoveryProfile, content?: LikeContent): Promise<LikeOutcome> => {
    try {
      const result = await discoveryApi.like(profile.id, content);
      if (result.isMatch) {
        track('match_created');
        if (mounted.current) setMatchName(profile.displayName);
      }
      if (mounted.current) dispatch({ type: 'advance', id: profile.id, spentPick: true });
      return { kind: 'sent', isMatch: result.isMatch };
    } catch (err) {
      const limit = isYourTurnLimit(err);
      if (limit) return { kind: 'yourTurnLimit', ...limit };
      if (isProfilePaused(err)) return { kind: 'paused' };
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
    position: state.seen + 1,
    total: state.seen + state.queue.length,
    remainingPicks: state.remainingPicks,
    dailyLimit: state.dailyLimit,
    done: state.status === 'ready' && (state.queue.length === 0 || state.remainingPicks <= 0),
    matchName,
    reload: load,
    like,
    pass,
    removeProfile,
  };
}
