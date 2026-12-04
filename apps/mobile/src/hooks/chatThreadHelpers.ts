/**
 * Constants, payload types and pure helpers of useChatThread (no React state).
 */

import type { Socket } from 'socket.io-client';
import type { Message } from '../api';
import type { DatePlan } from '../api/datePlan';
import { emitWithAck, SocketAckError, WS_EVENTS } from '../services/chatSocket';

export const PAGE_SIZE = 50;
// A reconnect catch-up walks back at most this many pages (500 messages) looking for a
// message it already has; beyond that the list is reset to the newest page.
export const MAX_GAP_PAGES = 10;
export const JOIN_RETRY_MS = 3000;
export const MAX_JOIN_RETRIES = 5;
export const TYPING_IDLE_MS = 2000;
export const TYPING_EXPIRE_MS = 5000;
// Permanent refusals only. The gateway's generic "Cannot join conversation" is also
// returned for transient failures, so it is retried instead of treated as a refusal.
const REFUSAL_CODE = 'CONVERSATION_UNAVAILABLE';
// A send into a conversation that was closed kindly: not an error, the thread turns read-only.
export const CLOSED_CODE = 'CONVERSATION_CLOSED';
/** Reason passed to block() when the server gives none. ChatThreadScreen maps it to a localized line, so it stays English. */
export const UNAVAILABLE_REASON = 'This conversation is not available.';

/** What `send_message` carries besides the conversation id (a voice message has no text). */
export interface SendFields {
  content: string;
  isVoiceNote?: boolean;
  voiceKey?: string;
  voiceDurationSec?: number;
}
// Goodbye system messages of "Close kindly". A closed conversation never reopens, so seeing one
// in the history proves the state even when the live event was missed while offline.
export const CLOSE_SYSTEM_KEYS: ReadonlySet<string> = new Set([
  'thanks_not_a_match',
  'not_ready',
  'met_someone',
]);
export const REFUSAL_PATTERN =
  /forbidden|blocked|not a participant|not matched|unmatched|no longer available/i;

const APP_STATE_RETRY_MS = 1000;
const MAX_APP_STATE_RETRIES = 5;

/** 'unknown' / null (iOS cold start, before the first event) count as foreground. */
export const isForeground = (state: string | null | undefined): boolean =>
  state === 'active' || state === 'unknown' || !state;

/**
 * Tell the server whether the app is in the foreground. The server only suppresses a
 * push when this is true AND the socket is in the conversation room (default false).
 * Sent with an ack: right after 'connect' the server may still be authenticating and
 * answers 'Not authenticated', so it is retried (with the then-current value).
 * join_conversation also carries the flag, which is the reliable path.
 */
export const reportAppState = async (
  sock: Socket,
  getForeground: () => boolean,
  attempt = 0
): Promise<void> => {
  try {
    await emitWithAck(sock, WS_EVENTS.APP_STATE, { foreground: getForeground() });
  } catch {
    if (attempt < MAX_APP_STATE_RETRIES && sock.connected) {
      setTimeout(() => {
        if (sock.connected) void reportAppState(sock, getForeground, attempt + 1);
      }, APP_STATE_RETRY_MS);
    }
  }
};

export type ThreadStatus = 'connecting' | 'online' | 'offline';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const errorMessage = (err: any, fallback: string): string =>
  err?.response?.data?.message || err?.message || fallback;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const isRefusal = (err: any): boolean =>
  err?.response?.status === 403 ||
  (err instanceof SocketAckError &&
    (err.code === REFUSAL_CODE || REFUSAL_PATTERN.test(err.message)));

/** Permanent client errors (e.g. 400 for a deleted cursor message) are not worth retrying. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const isPermanentClientError = (err: any): boolean => {
  const status = err?.response?.status;
  return (
    typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 429
  );
};

/** Same order as the server keyset: createdAt desc, then id desc for equal instants. */
export const compareNewestFirst = (a: Message, b: Message): number => {
  const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  if (diff !== 0) return diff;
  if (a.id === b.id) return 0;
  return a.id < b.id ? 1 : -1;
};

/** Newest-first list, de-duplicated by id. */
export const mergeMessages = (current: Message[], incoming: Message[]): Message[] => {
  const seen = new Set(current.map((m) => m.id));
  const added = incoming.filter((m) => !seen.has(m.id));
  return [...current, ...added].sort(compareNewestFirst);
};

export interface CatchUp {
  page: Message[];
  /** Replace the list with `page` (plus live arrivals) instead of merging into it. */
  reset: boolean;
  /** Ids held when the catch-up started; anything else in the list arrived during it. */
  known: Set<string>;
  failure?: unknown;
  stale?: boolean;
}

/** Payload of the `date_plan_updated` socket event (the plan never carries a check-in). */
export interface DatePlanUpdatedPayload {
  conversationId: string;
  plan: DatePlan;
  message?: Message;
}
