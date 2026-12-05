/**
 * Constants and small helpers shared by the chat service and its collaborators.
 *
 * @module Communication/Chat
 */

import { ForbiddenException } from '@nestjs/common';

export const CONVERSATION_UNAVAILABLE = 'CONVERSATION_UNAVAILABLE';
export const NOT_PARTICIPANT = 'NOT_PARTICIPANT';
/** Sending into a conversation that was closed kindly (it stays readable). */
export const CONVERSATION_CLOSED = 'CONVERSATION_CLOSED';

/** Conversations returned by default / at most when the client sends no limit. */
export const DEFAULT_CONVERSATION_LIMIT = 100;
/** Peers considered for presence fan-out; a user with more matches gets presence for the most recent ones. */
export const PRESENCE_PEER_LIMIT = 1000;

// Digital Entropy: Messages expire after 24 hours
const MESSAGE_EXPIRY_HOURS = 24;

export function refusal(message: string, code: string): ForbiddenException {
  return new ForbiddenException({ statusCode: 403, error: 'Forbidden', message, code });
}

/** Expiry time of a message created now (Digital Entropy - 24 hours). */
export function messageExpiresAt(): Date {
  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + MESSAGE_EXPIRY_HOURS);
  return expiresAt;
}

/**
 * Check if user is a participant in conversation
 */
export function isParticipant(
  conversation: { match: { user1Id: string; user2Id: string } },
  userId: string
): boolean {
  return conversation.match.user1Id === userId || conversation.match.user2Id === userId;
}
