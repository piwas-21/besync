/**
 * useChatThread
 * History (paginated), realtime send/receive, read marking, typing indicator,
 * reconnect on app foreground. Handles server refusals (blocked/unmatched).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { Socket } from 'socket.io-client';
import { chatApi, Message } from '../api';
import type { ConversationClosedPayload } from '../api/chat';
import { t } from '../i18n';
import type { DatePlan } from '../api/datePlan';
import {
  getChatSocket,
  disconnectChatSocket,
  emitWithAck,
  SocketAckError,
  WS_EVENTS,
} from '../services/chatSocket';

const PAGE_SIZE = 50;
// A reconnect catch-up walks back at most this many pages (500 messages) looking for a
// message it already has; beyond that the list is reset to the newest page.
export const MAX_GAP_PAGES = 10;
const JOIN_RETRY_MS = 3000;
export const MAX_JOIN_RETRIES = 5;
const TYPING_IDLE_MS = 2000;
const TYPING_EXPIRE_MS = 5000;
// Permanent refusals only. The gateway's generic "Cannot join conversation" is also
// returned for transient failures, so it is retried instead of treated as a refusal.
const REFUSAL_CODE = 'CONVERSATION_UNAVAILABLE';
// A send into a conversation that was closed kindly: not an error, the thread turns read-only.
const CLOSED_CODE = 'CONVERSATION_CLOSED';
/** Reason passed to block() when the server gives none. ChatThreadScreen maps it to a localized line, so it stays English. */
const UNAVAILABLE_REASON = 'This conversation is not available.';

/** What `send_message` carries besides the conversation id (a voice message has no text). */
interface SendFields {
  content: string;
  isVoiceNote?: boolean;
  voiceKey?: string;
  voiceDurationSec?: number;
}
// Goodbye system messages of "Close kindly". A closed conversation never reopens, so seeing one
// in the history proves the state even when the live event was missed while offline.
const CLOSE_SYSTEM_KEYS: ReadonlySet<string> = new Set([
  'thanks_not_a_match',
  'not_ready',
  'met_someone',
]);
const REFUSAL_PATTERN =
  /forbidden|blocked|not a participant|not matched|unmatched|no longer available/i;

const APP_STATE_RETRY_MS = 1000;
const MAX_APP_STATE_RETRIES = 5;

/** 'unknown' / null (iOS cold start, before the first event) count as foreground. */
const isForeground = (state: string | null | undefined): boolean =>
  state === 'active' || state === 'unknown' || !state;

/**
 * Tell the server whether the app is in the foreground. The server only suppresses a
 * push when this is true AND the socket is in the conversation room (default false).
 * Sent with an ack: right after 'connect' the server may still be authenticating and
 * answers 'Not authenticated', so it is retried (with the then-current value).
 * join_conversation also carries the flag, which is the reliable path.
 */
const reportAppState = async (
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
const errorMessage = (err: any, fallback: string): string =>
  err?.response?.data?.message || err?.message || fallback;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const isRefusal = (err: any): boolean =>
  err?.response?.status === 403 ||
  (err instanceof SocketAckError &&
    (err.code === REFUSAL_CODE || REFUSAL_PATTERN.test(err.message)));

/** Permanent client errors (e.g. 400 for a deleted cursor message) are not worth retrying. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const isPermanentClientError = (err: any): boolean => {
  const status = err?.response?.status;
  return (
    typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 429
  );
};

/** Same order as the server keyset: createdAt desc, then id desc for equal instants. */
const compareNewestFirst = (a: Message, b: Message): number => {
  const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  if (diff !== 0) return diff;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
};

/** Newest-first list, de-duplicated by id. */
const mergeMessages = (current: Message[], incoming: Message[]): Message[] => {
  const seen = new Set(current.map((m) => m.id));
  const added = incoming.filter((m) => !seen.has(m.id));
  return [...current, ...added].sort(compareNewestFirst);
};

interface CatchUp {
  page: Message[];
  /** Replace the list with `page` (plus live arrivals) instead of merging into it. */
  reset: boolean;
  /** Ids held when the catch-up started; anything else in the list arrived during it. */
  known: Set<string>;
  failure?: unknown;
  stale?: boolean;
}

/** Payload of the `date_plan_updated` socket event (the plan never carries a check-in). */
interface DatePlanUpdatedPayload {
  conversationId: string;
  plan: DatePlan;
  message?: Message;
}

/**
 * @param initiallyClosed the conversation is already closed (from the list); the hook also
 * learns it from the live `conversation_closed` event, a refused send and the history itself.
 */
export function useChatThread(
  conversationId: string,
  currentUserId?: string,
  initiallyClosed = false
) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [closedLive, setClosedLive] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [status, setStatus] = useState<ThreadStatus>('connecting');
  const [isOtherTyping, setIsOtherTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const messagesRef = useRef<Message[]>([]);
  const loadingMoreRef = useRef(false);
  // List generation: bumped when a catch-up resets the list. A loadMore whose generation
  // changed while awaiting discards its result (it belongs to the old list); a loadMore
  // across a non-reset catch-up still merges, since its older page is still valid.
  const generationRef = useRef(0);
  // At most one loadHistory per conversation at a time (join retry + reconnect overlap).
  const historyInFlightRef = useRef<{ conversationId: string; catchUp: boolean } | null>(null);
  // A loadHistory asked for while one runs (e.g. a reconnect mid catch-up) runs once more afterwards,
  // so messages sent during the disconnect are not lost at the top of the list.
  const historyRerunRef = useRef(false);
  const loadHistoryRef = useRef<(() => Promise<void>) | null>(null);
  const mountedRef = useRef(true);
  const conversationRef = useRef(conversationId);
  conversationRef.current = conversationId;
  const typingExpireRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingIdleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingSentRef = useRef(false);
  const blockedRef = useRef(false);
  const joinedRef = useRef(false);
  const boundSocketRef = useRef<Socket | null>(null);
  const attachRef = useRef<() => Promise<void>>(async () => undefined);
  const joinRetryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Seeded from the real state; kept current by the AppState listener below.
  const appActiveRef = useRef(isForeground(AppState.currentState));
  // False while another screen is on top of this thread (stacked threads).
  const focusedRef = useRef(true);
  const navigation = useNavigation();
  const getForeground = useCallback(() => appActiveRef.current, []);
  // Joined (and counted as watching) only while the app is active AND this screen is focused.
  const canWatch = useCallback(() => appActiveRef.current && focusedRef.current, []);
  messagesRef.current = messages;

  // Read-only: told by the caller, by a live event / refused send, or proven by the goodbye in
  // the history (covers a close that happened while this device was offline).
  const closed = useMemo(
    () =>
      initiallyClosed ||
      closedLive ||
      messages.some((m) => !!m.systemKey && CLOSE_SYSTEM_KEYS.has(m.systemKey)),
    [initiallyClosed, closedLive, messages]
  );
  // A ref, so sendMessage / notifyTyping keep their identity and still see the latest state.
  const closedRef = useRef(closed);
  closedRef.current = closed;

  const block = useCallback((reason: string) => {
    blockedRef.current = true;
    setBlockedReason(reason);
  }, []);

  const markUnreadAsRead = useCallback(
    (list: Message[]) => {
      const sock = socketRef.current;
      // Not while backgrounded: the messages stay unread until the next foreground.
      if (!appActiveRef.current) return;
      if (!sock?.connected || !currentUserId || blockedRef.current) return;
      const unread = list.filter((m) => !m.isRead && m.senderId !== currentUserId);
      if (unread.length === 0) return;
      const ids = new Set(unread.map((m) => m.id));
      setMessages((prev) => prev.map((m) => (ids.has(m.id) ? { ...m, isRead: true } : m)));
      unread.forEach((m) => {
        emitWithAck(sock, WS_EVENTS.MARK_READ, { messageId: m.id }).catch(() => undefined);
      });
    },
    [currentUserId]
  );

  /**
   * Newest page, plus (on a reconnect) the pages between it and what we already had.
   * Paging runs from the oldest message backwards, so a hole between the old newest
   * message and a fresh newest page would never be filled by loadMore. We therefore keep
   * fetching older pages (server keyset `before`) until one contains a known message or
   * a short page proves the start of the thread. Past MAX_GAP_PAGES the list is reset to
   * the newest page instead and normal paging fills backwards (hasMore stays true).
   */
  const fetchCatchUp = useCallback(
    async (isCurrent: () => boolean): Promise<CatchUp> => {
      const known = new Set(messagesRef.current.map((m) => m.id));
      let collected = await chatApi.getMessages(conversationId, PAGE_SIZE);
      if (known.size === 0) return { page: collected, reset: false, known };
      let last = collected;
      for (let n = 1; ; n += 1) {
        if (!isCurrent()) return { page: [], reset: false, known, stale: true };
        if (last.length < PAGE_SIZE || last.some((m) => known.has(m.id))) {
          return { page: collected, reset: false, known };
        }
        if (n >= MAX_GAP_PAGES) {
          return { page: collected.slice(0, PAGE_SIZE), reset: true, known };
        }
        try {
          last = await chatApi.getMessages(conversationId, PAGE_SIZE, last[last.length - 1].id);
        } catch (failure) {
          // Keep what was collected: resetting to it leaves no hole, and paging goes on.
          return { page: collected, reset: true, known, failure };
        }
        collected = [...collected, ...last];
      }
    },
    [conversationId]
  );

  const loadHistory = useCallback(async () => {
    // One loadHistory per conversation at a time (join retry and reconnect can overlap).
    const running = historyInFlightRef.current;
    if (running?.conversationId === conversationId) {
      // Only a catch-up of a list we already show can miss messages sent meanwhile; the
      // first load of an empty thread overlapping its own join needs no second run.
      if (running.catchUp || messagesRef.current.length > 0) historyRerunRef.current = true;
      return;
    }
    const token = { conversationId, catchUp: messagesRef.current.length > 0 };
    historyInFlightRef.current = token;
    historyRerunRef.current = false;
    const isCurrent = () => mountedRef.current && conversationRef.current === conversationId;
    let stale = false;
    try {
      const wasEmpty = messagesRef.current.length === 0;
      const { page, reset, known, failure, stale: abandoned } = await fetchCatchUp(isCurrent);
      if (abandoned || !isCurrent()) {
        stale = true;
        return;
      }
      if (reset) {
        // Keep live arrivals (not held when the catch-up began) and anything newer.
        setMessages((prev) =>
          mergeMessages(
            page,
            prev.filter((m) => !known.has(m.id) || compareNewestFirst(m, page[0]) < 0)
          )
        );
        generationRef.current += 1; // a loadMore in flight belongs to the old list
        setHasMore(true);
      } else {
        setMessages((prev) => mergeMessages(prev, page));
        setHasMore((prevHasMore) => (wasEmpty ? page.length >= PAGE_SIZE : prevHasMore));
      }
      markUnreadAsRead(page);
      if (failure) throw failure;
    } catch (err) {
      if (!isCurrent()) {
        stale = true;
        return;
      }
      if (isRefusal(err)) block(errorMessage(err, UNAVAILABLE_REASON));
      else setError(errorMessage(err, t('errors.chat.loadMessages')));
    } finally {
      if (historyInFlightRef.current === token) historyInFlightRef.current = null;
      if (!stale) setIsLoading(false);
      if (historyRerunRef.current && isCurrent()) {
        historyRerunRef.current = false;
        void loadHistoryRef.current?.();
      }
    }
  }, [conversationId, fetchCatchUp, block, markUnreadAsRead]);
  loadHistoryRef.current = loadHistory;

  const loadMore = useCallback(async () => {
    const list = messagesRef.current;
    // A ref, not state: two onEndReached calls before a re-render must send one request.
    if (loadingMoreRef.current || !hasMore || list.length === 0) return;
    if (historyInFlightRef.current?.conversationId === conversationId) return; // catch-up runs
    loadingMoreRef.current = true;
    setIsLoadingMore(true);
    const generation = generationRef.current;
    const isCurrent = () =>
      mountedRef.current &&
      conversationRef.current === conversationId &&
      generationRef.current === generation;
    try {
      const oldest = list[list.length - 1];
      const page = await chatApi.getMessages(conversationId, PAGE_SIZE, oldest.id);
      // The list was replaced or reloaded meanwhile: this page no longer fits it.
      if (!isCurrent()) return;
      setMessages((prev) => mergeMessages(prev, page));
      setHasMore(page.length >= PAGE_SIZE);
    } catch (err) {
      // Network / 5xx: keep hasMore so scrolling again retries. Permanent 4xx: stop.
      if (isCurrent() && isPermanentClientError(err)) setHasMore(false);
    } finally {
      loadingMoreRef.current = false;
      if (mountedRef.current) setIsLoadingMore(false);
    }
  }, [conversationId, hasMore]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Socket lifecycle
  useEffect(() => {
    let cancelled = false;
    let joinAttempts = 0;

    const clearJoinRetry = () => {
      if (joinRetryRef.current) {
        clearTimeout(joinRetryRef.current);
        joinRetryRef.current = null;
      }
    };

    const join = async (sock: Socket) => {
      joinedRef.current = false;
      clearJoinRetry();
      // Never join while the app is not active or this screen is covered (reconnects and
      // retries can fire in the background); foreground / focus join again.
      if (!canWatch()) return;
      try {
        // The join carries the app state; the server applies it only if the join succeeds.
        await emitWithAck(sock, WS_EVENTS.JOIN_CONVERSATION, {
          conversationId,
          foreground: appActiveRef.current,
        });
      } catch (err) {
        if (cancelled || boundSocketRef.current !== sock) return;
        if (!canWatch()) return; // backgrounded / covered meanwhile: no retry loop
        if (isRefusal(err)) {
          block(errorMessage(err, UNAVAILABLE_REASON));
        } else {
          // Timeout / transport / transient server error: not a refusal, so stay retryable.
          setStatus('offline');
          joinAttempts += 1;
          if (joinAttempts <= MAX_JOIN_RETRIES) {
            setError(errorMessage(err, t('errors.chat.joinRetrying')));
            joinRetryRef.current = setTimeout(() => join(sock), JOIN_RETRY_MS * joinAttempts);
          } else {
            // Give up until the next reconnect or app foreground, which call join() again.
            setError(t('errors.chat.joinFailed'));
          }
        }
        return;
      }
      if (cancelled || boundSocketRef.current !== sock) return;
      if (!canWatch()) {
        // The ack landed after the app went to the background (or the screen was
        // covered): undo the join right away.
        sock.emit(WS_EVENTS.LEAVE_CONVERSATION, { conversationId });
        joinedRef.current = false;
        return;
      }
      // A successful join proves the conversation is usable again.
      joinAttempts = 0;
      blockedRef.current = false;
      joinedRef.current = true;
      setBlockedReason(null);
      setError(null);
      setStatus('online');
      // Catch up on anything missed while disconnected.
      loadHistory();
    };

    const onConnect = () => {
      const sock = boundSocketRef.current;
      joinAttempts = 0; // a fresh connection gets a fresh retry budget
      if (sock) {
        // A new server-side socket starts with foreground=false. Report the state (acked,
        // retried) and join; the join carries the state too, so neither can be lost.
        void reportAppState(sock, getForeground);
        join(sock);
      }
    };
    const onDisconnect = () => {
      joinedRef.current = false;
      setStatus('offline');
    };
    const onNewMessage = (msg: Message) => {
      if (msg.conversationId !== conversationId) return;
      setMessages((prev) => mergeMessages(prev, [msg]));
      if (msg.senderId !== currentUserId) markUnreadAsRead([msg]);
    };
    const onConversationClosed = (payload: ConversationClosedPayload) => {
      if (payload?.conversationId !== conversationId) return;
      setClosedLive(true);
      if (payload.message) {
        setMessages((prev) => mergeMessages(prev, [payload.message]));
        if (payload.message.senderId !== currentUserId) markUnreadAsRead([payload.message]);
      }
    };
    // date_plan_updated reaches every socket of both users, so it is filtered by conversation.
    const onDatePlanUpdated = (payload: DatePlanUpdatedPayload) => {
      if (payload?.conversationId !== conversationId || !payload.message) return;
      const { message } = payload;
      setMessages((prev) => mergeMessages(prev, [message]));
      if (message.senderId !== currentUserId) markUnreadAsRead([message]);
    };
    const onTyping = (p: { userId: string; isTyping: boolean; conversationId: string }) => {
      if (p.conversationId !== conversationId || p.userId === currentUserId) return;
      setIsOtherTyping(p.isTyping);
      if (typingExpireRef.current) clearTimeout(typingExpireRef.current);
      if (p.isTyping) {
        typingExpireRef.current = setTimeout(() => setIsOtherTyping(false), TYPING_EXPIRE_MS);
      }
    };
    const onServerError = (p: { message?: string; code?: string } | string) => {
      if (typeof p !== 'string' && p?.code === CLOSED_CODE) {
        setClosedLive(true);
        return;
      }
      const text = typeof p === 'string' ? p : (p?.message ?? 'Chat error');
      if (REFUSAL_PATTERN.test(text)) block(text);
      else setError(text);
    };

    const unbind = () => {
      const old = boundSocketRef.current;
      if (!old) return;
      old.off('connect', onConnect);
      old.off('disconnect', onDisconnect);
      old.off('connect_error', onDisconnect);
      old.off(WS_EVENTS.NEW_MESSAGE, onNewMessage);
      old.off(WS_EVENTS.CONVERSATION_CLOSED, onConversationClosed);
      old.off(WS_EVENTS.DATE_PLAN_UPDATED, onDatePlanUpdated);
      old.off(WS_EVENTS.USER_TYPING, onTyping);
      old.off(WS_EVENTS.ERROR, onServerError);
      boundSocketRef.current = null;
      socketRef.current = null;
    };

    // (Re)attach to the shared socket. If the singleton was torn down (e.g. token lost)
    // this builds a fresh socket and rebinds all listeners.
    const attach = async () => {
      try {
        const sock = await getChatSocket();
        if (cancelled) return;
        // Foreground / explicit re-attach gets a fresh join retry budget.
        joinAttempts = 0;
        if (boundSocketRef.current !== sock) {
          unbind();
          boundSocketRef.current = sock;
          socketRef.current = sock;
          sock.on('connect', onConnect);
          sock.on('disconnect', onDisconnect);
          sock.on('connect_error', onDisconnect);
          sock.on(WS_EVENTS.NEW_MESSAGE, onNewMessage);
          sock.on(WS_EVENTS.CONVERSATION_CLOSED, onConversationClosed);
          sock.on(WS_EVENTS.DATE_PLAN_UPDATED, onDatePlanUpdated);
          sock.on(WS_EVENTS.USER_TYPING, onTyping);
          sock.on(WS_EVENTS.ERROR, onServerError);
        }
        if (sock.connected) {
          // Already connected (shared socket): no 'connect' event will report the state.
          void reportAppState(sock, getForeground);
          join(sock);
        } else {
          setStatus('connecting');
          sock.connect();
        }
      } catch {
        setStatus('offline');
      }
    };
    attachRef.current = attach;
    attach();

    return () => {
      cancelled = true;
      clearJoinRetry();
      if (typingExpireRef.current) clearTimeout(typingExpireRef.current);
      if (typingIdleRef.current) clearTimeout(typingIdleRef.current);
      const sock = boundSocketRef.current;
      if (sock?.connected) sock.emit(WS_EVENTS.LEAVE_CONVERSATION, { conversationId });
      unbind();
      joinedRef.current = false;
      // Leaving the thread closes the socket; the next thread reconnects lazily.
      disconnectChatSocket();
    };
  }, [
    conversationId,
    currentUserId,
    loadHistory,
    markUnreadAsRead,
    block,
    canWatch,
    getForeground,
  ]);

  // A live "closed" belongs to one conversation.
  useEffect(() => {
    setClosedLive(false);
  }, [conversationId]);

  // Initial history (works even while the socket is down)
  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  // Foreground tracking. The server pushes a new message unless this socket is in the
  // room AND reported foreground, so on every change we report the state; leaving the
  // room when not active is a secondary measure. Rejoin/reconnect on foreground.
  // Stop watching: cancel a pending join retry and leave the room (an in-flight join
  // ack that lands later is undone in join()). Used on background and on blur.
  const stopWatching = useCallback(() => {
    if (joinRetryRef.current) {
      clearTimeout(joinRetryRef.current);
      joinRetryRef.current = null;
    }
    const sock = socketRef.current;
    if (sock?.connected) sock.emit(WS_EVENTS.LEAVE_CONVERSATION, { conversationId });
    joinedRef.current = false;
  }, [conversationId]);

  // Start watching again (foreground / focus): mark what arrived and was kept unread,
  // then catch up or rejoin.
  const resumeWatching = useCallback(() => {
    markUnreadAsRead(messagesRef.current);
    if (joinedRef.current && socketRef.current?.connected) loadHistory();
    else attachRef.current();
  }, [loadHistory, markUnreadAsRead]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const active = isForeground(state);
      appActiveRef.current = active;
      const sock = socketRef.current;
      if (sock?.connected) void reportAppState(sock, getForeground);

      if (!active) stopWatching();
      else if (focusedRef.current) resumeWatching();
    });
    return () => sub.remove();
  }, [getForeground, stopWatching, resumeWatching]);

  // Stacked threads: a thread under another screen must not stay in its room as
  // "watching". Leave on blur, rejoin on focus (same paths as background / foreground).
  useEffect(() => {
    const offBlur = navigation.addListener('blur', () => {
      focusedRef.current = false;
      stopWatching();
    });
    const offFocus = navigation.addListener('focus', () => {
      if (focusedRef.current) return; // the initial focus: the mount flow already joins
      focusedRef.current = true;
      if (appActiveRef.current) resumeWatching();
    });
    return () => {
      offBlur();
      offFocus();
    };
  }, [navigation, stopWatching, resumeWatching]);

  /** Emits one message; `failure` is the neutral line when the server's refusal is not a known state. */
  const deliver = useCallback(
    async (fields: SendFields, failure?: string): Promise<boolean> => {
      const sock = socketRef.current;
      // A closed chat is read-only: nothing is sent (the server would refuse it anyway).
      if (blockedRef.current || closedRef.current) return false;
      if (!sock?.connected || !joinedRef.current) {
        // No REST send endpoint exists, so sending requires the socket.
        setError(t('errors.chat.offline'));
        return false;
      }
      try {
        const ack = await emitWithAck(sock, WS_EVENTS.SEND_MESSAGE, {
          conversationId,
          ...fields,
        });
        if (ack.message) setMessages((prev) => mergeMessages(prev, [ack.message as Message]));
        setError(null);
        return true;
      } catch (err) {
        if (err instanceof SocketAckError && err.code === CLOSED_CODE) {
          // Closed kindly (maybe from another device): the thread turns read-only, no error.
          setClosedLive(true);
          return false;
        }
        const msg = failure ?? errorMessage(err, 'Failed to send message');
        if (isRefusal(err)) block(errorMessage(err, msg));
        else setError(msg);
        return false;
      }
    },
    [conversationId, block]
  );

  const sendMessage = useCallback(
    async (content: string): Promise<boolean> => {
      const text = content.trim();
      return text ? deliver({ content: text }) : false;
    },
    [deliver]
  );

  /** Sends an uploaded voice message (the file is already in storage under `voiceKey`). */
  const sendVoiceMessage = useCallback(
    ({ voiceKey, durationSec }: { voiceKey: string; durationSec: number }): Promise<boolean> =>
      deliver(
        { content: '', isVoiceNote: true, voiceKey, voiceDurationSec: durationSec },
        t('chat.voice.sendFailed')
      ),
    [deliver]
  );

  const notifyTyping = useCallback(
    (isTyping: boolean) => {
      const sock = socketRef.current;
      if (!sock?.connected || blockedRef.current || closedRef.current) return;
      if (typingIdleRef.current) clearTimeout(typingIdleRef.current);
      if (isTyping) {
        if (!isTypingSentRef.current) {
          isTypingSentRef.current = true;
          sock.emit(WS_EVENTS.TYPING, { conversationId, isTyping: true });
        }
        typingIdleRef.current = setTimeout(() => notifyTyping(false), TYPING_IDLE_MS);
      } else if (isTypingSentRef.current) {
        isTypingSentRef.current = false;
        sock.emit(WS_EVENTS.TYPING, { conversationId, isTyping: false });
      }
    },
    [conversationId]
  );

  return {
    messages,
    closed,
    isLoading,
    isLoadingMore,
    hasMore,
    status,
    isOtherTyping,
    error,
    blockedReason,
    loadMore,
    sendMessage,
    sendVoiceMessage,
    notifyTyping,
    clearError: () => setError(null),
  };
}
