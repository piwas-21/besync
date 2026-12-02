/**
 * Push notification tap targets
 *
 * Turns the `data` payload of a tapped push (set by core-api's notifications
 * domain) into a navigation target. Pure: no React, no navigation imports.
 *
 * NEW_MESSAGE -> the conversation thread; NEW_MATCH -> the Chat tab;
 * DATE_PLAN (T-074: kind, conversationId, planId, no names) -> the conversation thread.
 * DATE_CHECK_IN (conversationId, planId, no names) -> the same thread, which shows the date plan.
 * CONVERSATION_CLOSED (T-200: conversationId only, no names) -> the same thread, which shows the
 * kind goodbye; without a conversationId it is ignored.
 */

export type NotificationTarget =
  | {
      kind: 'message';
      conversationId: string;
      otherUserId: string | null;
      otherUserName: string;
    }
  | { kind: 'match' }
  /** The payload carries no name: the handler resolves it or falls back to a neutral title. */
  | { kind: 'datePlan'; conversationId: string };

export const FALLBACK_NAME = 'Chat';

const text = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;

export function parseNotificationTarget(data: unknown): NotificationTarget | null {
  if (typeof data !== 'object' || data === null) return null;
  const payload = data as Record<string, unknown>;

  if (payload.type === 'NEW_MESSAGE') {
    const conversationId = text(payload.conversationId);
    if (!conversationId) return null;
    return {
      kind: 'message',
      conversationId,
      otherUserId: text(payload.otherUserId),
      otherUserName: text(payload.otherUserName) ?? FALLBACK_NAME,
    };
  }

  // Any `kind` (proposed/accepted/declined/cancelled, or one a newer server adds) opens the same
  // thread, so it is not validated: only the conversation matters for routing.
  // DATE_CHECK_IN carries conversationId and planId only and opens the same thread; without a
  // conversationId there is nothing to open, so it is ignored.
  if (
    payload.type === 'DATE_PLAN' ||
    payload.type === 'DATE_CHECK_IN' ||
    payload.type === 'CONVERSATION_CLOSED'
  ) {
    const conversationId = text(payload.conversationId);
    return conversationId ? { kind: 'datePlan', conversationId } : null;
  }

  if (payload.type === 'NEW_MATCH') return { kind: 'match' };

  return null;
}
