/**
 * Notification content
 *
 * Few types, no marketing (anti-dopamine): NEW_MATCH, NEW_MESSAGE and quiet conversation events
 * (reminder, date plan, kind close).
 * Privacy: the push body never contains message text, only "New message from
 * <first name>", so it is safe on a lock screen.
 */

export enum NotificationType {
  NEW_MATCH = 'NEW_MATCH',
  NEW_MESSAGE = 'NEW_MESSAGE',
  /** T-073: one quiet nudge after a conversation waited 5 days on the user. */
  QUIET_REMINDER = 'QUIET_REMINDER',
  /** T-071: the user's own "how is your date going?" check-in. Never names the person or the place. */
  DATE_CHECK_IN = 'DATE_CHECK_IN',
  /** T-074: the other person proposed, answered or cancelled a date. Never names anyone or anything. */
  DATE_PLAN = 'DATE_PLAN',
  /** T-200: the other person closed the conversation kindly. Never names anyone. */
  CONVERSATION_CLOSED = 'CONVERSATION_CLOSED',
}

export type DatePlanPushKind = 'proposed' | 'accepted' | 'declined' | 'cancelled';

const DATE_PLAN_BODY: Record<DatePlanPushKind, string> = {
  proposed: 'You have a new date proposal. Open the chat to answer.',
  accepted: 'Your date is confirmed.',
  declined: 'Your date proposal was not accepted this time.',
  cancelled: 'A planned date was cancelled.',
};

/** Preference column that gates each notification type. */
export const PREFERENCE_KEY = {
  [NotificationType.NEW_MATCH]: 'newMatch',
  [NotificationType.NEW_MESSAGE]: 'newMessage',
  // Same opt-out as new messages: it is about a conversation, there is no separate switch
  [NotificationType.QUIET_REMINDER]: 'newMessage',
  // A safety check-in the user asked for themselves: no switch can silence it
  [NotificationType.DATE_CHECK_IN]: null,
  // Same opt-out as new messages: the date planner lives in the chat, there is no separate switch
  [NotificationType.DATE_PLAN]: 'newMessage',
  // Same opt-out as new messages: it is about a conversation, there is no separate switch
  [NotificationType.CONVERSATION_CLOSED]: 'newMessage',
} as const;

export interface NotificationData {
  /** The other person: the match partner or the message sender. */
  otherUserId: string;
  matchId?: string;
  conversationId?: string;
  /** DATE_CHECK_IN and DATE_PLAN: the plan the push belongs to. */
  planId?: string;
  /** DATE_PLAN only (required there): what happened to the plan. */
  kind?: DatePlanPushKind;
}

/** What a DATE_PLAN push needs: the plan, the conversation and what happened. */
export interface DatePlanNotificationData extends NotificationData {
  conversationId: string;
  planId: string;
  kind: DatePlanPushKind;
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
    case NotificationType.DATE_CHECK_IN: {
      // Lock-screen safe: no name, no place, no time of the date. Only what the app needs to open
      // the right chat (so the generic base data, which names the other person, is not used).
      const checkIn: Record<string, string> = { type };
      if (data.conversationId) checkIn.conversationId = data.conversationId;
      if (data.planId) checkIn.planId = data.planId;
      return { title: 'BeSync', body: 'How is your date going? Tap to check in.', data: checkIn };
    }
    case NotificationType.DATE_PLAN: {
      // Lock-screen safe like DATE_CHECK_IN: no name, place, time or note, and no otherUser* data
      const { kind } = data;
      // No guess: a DATE_PLAN push without a kind is a bug; send() catches this and sends nothing
      if (!kind) throw new Error('DATE_PLAN content needs a kind');
      const plan: Record<string, string> = { type, kind };
      if (data.conversationId) plan.conversationId = data.conversationId;
      if (data.planId) plan.planId = data.planId;
      return { title: 'BeSync', body: DATE_PLAN_BODY[kind], data: plan };
    }
    case NotificationType.CONVERSATION_CLOSED: {
      // Lock-screen safe: no name, no otherUser* data; only what the app needs to open the thread
      const closed: Record<string, string> = { type };
      if (data.conversationId) closed.conversationId = data.conversationId;
      return {
        title: 'BeSync',
        body: 'A chat was closed with a kind goodbye. Tap to read it.',
        data: closed,
      };
    }
  }
}
