/**
 * The Discover deck as plain data: its state, the reducer that moves it, the outcomes a like or an
 * undo report to the screen, and when the deck counts as done. Used by `useDiscoverDeck`.
 */

import type { DiscoveryProfile, FeedFiltersView, OpeningContext } from '../../api/discover';
import type { PublicProfile } from '../../api/profile';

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

export type Detail = PublicProfile | 'failed';

export interface DeckState {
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

export type DeckAction =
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

export const initialDeckState: DeckState = {
  status: 'loading',
  queue: [],
  seen: 0,
  remainingPicks: 0,
  dailyLimit: 0,
  restoredId: null,
};

export function deckReducer(state: DeckState, action: DeckAction): DeckState {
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

export const statusOf = (err: unknown): number | undefined =>
  (err as { response?: { status?: number } })?.response?.status;

/** Nothing left to show: an empty queue, or no picks left unless the card on top was just restored. */
export function isDeckDone(state: DeckState): boolean {
  return state.status === 'ready' && (state.queue.length === 0 || (state.remainingPicks <= 0 && state.queue[0]?.id !== state.restoredId));
}
