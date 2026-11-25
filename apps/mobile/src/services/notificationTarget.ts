/**
 * Push notification tap targets
 *
 * Turns the `data` payload of a tapped push (set by core-api's notifications
 * domain) into a navigation target. Pure: no React, no navigation imports.
 *
 * NEW_MESSAGE -> the conversation thread; NEW_MATCH -> the Chat tab.
 */

export type NotificationTarget =
  | {
      kind: 'message';
      conversationId: string;
      otherUserId: string | null;
      otherUserName: string;
    }
  | { kind: 'match' };

const FALLBACK_NAME = 'Chat';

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

  if (payload.type === 'NEW_MATCH') return { kind: 'match' };

  return null;
}
