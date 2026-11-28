/**
 * Notification content
 *
 * Two types only (anti-dopamine, no marketing): NEW_MATCH and NEW_MESSAGE.
 * Privacy: the push body never contains message text, only "New message from
 * <first name>", so it is safe on a lock screen.
 */

export enum NotificationType {
  NEW_MATCH = 'NEW_MATCH',
  NEW_MESSAGE = 'NEW_MESSAGE',
  /** T-073: one quiet nudge after a conversation waited 5 days on the user. */
  QUIET_REMINDER = 'QUIET_REMINDER',
}

/** Preference column that gates each notification type. */
export const PREFERENCE_KEY = {
  [NotificationType.NEW_MATCH]: 'newMatch',
  [NotificationType.NEW_MESSAGE]: 'newMessage',
  // Same opt-out as new messages: it is about a conversation, there is no separate switch
  [NotificationType.QUIET_REMINDER]: 'newMessage',
} as const;

export interface NotificationData {
  /** The other person: the match partner or the message sender. */
  otherUserId: string;
  matchId?: string;
  conversationId?: string;
}

export interface PushContent {
  title: string;
  body: string;
  /** Delivered to the app; used for tap navigation. Never contains message text. */
  data: Record<string, string>;
}

const MAX_NAME_LENGTH = 30;
const FALLBACK_NAME = 'Someone';

/** First word of a display name, capped; a fallback when there is none. */
export function firstName(displayName?: string | null): string {
  const first = (displayName ?? '').trim().split(/\s+/)[0] ?? '';
  return first ? first.slice(0, MAX_NAME_LENGTH) : FALLBACK_NAME;
}

export function buildPushContent(
  type: NotificationType,
  data: NotificationData,
  otherFirstName: string
): PushContent {
  const base: Record<string, string> = {
    type,
    otherUserId: data.otherUserId,
    otherUserName: otherFirstName,
  };
  if (data.matchId) base.matchId = data.matchId;
  if (data.conversationId) base.conversationId = data.conversationId;

  switch (type) {
    case NotificationType.NEW_MATCH:
      return { title: 'BeSync', body: `New match: ${otherFirstName}`, data: base };
    case NotificationType.NEW_MESSAGE:
      return { title: 'BeSync', body: `New message from ${otherFirstName}`, data: base };
    case NotificationType.QUIET_REMINDER:
      return {
        title: 'BeSync',
        body: `${otherFirstName} is waiting for your reply — answer or close kindly.`,
        data: base,
      };
  }
}
