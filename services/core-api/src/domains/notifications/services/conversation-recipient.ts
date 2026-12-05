/**
 * Who gets a conversation push: the other participant of the match.
 *
 * @module Notifications
 */

/** Prisma select for the match of a conversation (participants and status). */
export const MATCH_SELECT = {
  match: { select: { user1Id: true, user2Id: true, status: true } },
} as const;

/** The other participant of the pair, or null when `actorId` is not part of it. */
export function otherParticipant(
  match: { user1Id: string; user2Id: string },
  actorId: string
): string | null {
  if (actorId !== match.user1Id && actorId !== match.user2Id) return null;
  return actorId === match.user1Id ? match.user2Id : match.user1Id;
}
