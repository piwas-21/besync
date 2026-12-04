/**
 * What a like means for the deck (used by useDiscoverDeck): the match to show when it matched, and
 * for a refused like the outcome the screen handles plus the deck change it needs, if any.
 */
import type { DiscoveryProfile, LikeResponse } from '../../api/discover';
import { isDailyLikesReached, isProfilePaused, isYourTurnLimit } from '../../api/apiError';
import { statusOf, type DeckAction, type LikeOutcome, type MatchInfo } from './deckState';
import { orderPhotos } from './storyModel';

/** The match moment's data: who, their first photo, and the match id and liked item when the server sent them. */
export const matchInfoOf = (profile: DiscoveryProfile, result: LikeResponse): MatchInfo => ({
  userId: profile.id,
  name: profile.displayName,
  photoUrl: orderPhotos(profile.photos)[0]?.url ?? null,
  ...(result.matchId ? { matchId: result.matchId } : {}),
  ...(result.openingContext ? { openingContext: result.openingContext } : {}),
});

export interface RefusedLike {
  outcome: LikeOutcome;
  /** Applied to the deck while the screen is still there. */
  action?: DeckAction;
}

/** A failed like: a refusal the screen explains, a card to drop, or a plain failure that keeps the card. */
export function refusedLike(err: unknown, profileId: string): RefusedLike {
  const limit = isYourTurnLimit(err);
  if (limit) return { outcome: { kind: 'yourTurnLimit', ...limit } };
  if (isProfilePaused(err)) return { outcome: { kind: 'paused' } };
  // The server's count wins over ours (another device, an older feed): show "today's set".
  if (isDailyLikesReached(err)) return { outcome: { kind: 'dailyLimit' }, action: { type: 'limitReached' } };
  if (statusOf(err) === 404) return { outcome: { kind: 'unavailable' }, action: { type: 'remove', id: profileId } };
  return { outcome: { kind: 'failed' } };
}
