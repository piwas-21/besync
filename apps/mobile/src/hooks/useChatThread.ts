/**
 * useChatThread
 * History (paginated), realtime send/receive, read marking, typing indicator,
 * reconnect on app foreground. Handles server refusals (blocked/unmatched).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { Socket } from 'socket.io-client';
import { chatApi, Message } from '../api';
import {
  getChatSocket,
  disconnectChatSocket,
  emitWithAck,
  SocketAckError,
  WS_EVENTS,
} from '../services/chatSocket';

// TODO(T-010): re-enable once the server cursor is time-ordered. The API filters
// `id < before` on UUIDs, which are not chronological, so older pages are unreliable.
const PAGINATION_ENABLED = false;
const PAGE_SIZE = 50;
const JOIN_RETRY_MS = 3000;
const MAX_JOIN_RETRIES = 5;
const TYPING_IDLE_MS = 2000;
const TYPING_EXPIRE_MS = 5000;
// Permanent refusals only. The gateway's generic "Cannot join conversation" is also
// returned for transient failures, so it is retried instead of treated as a refusal.
const REFUSAL_CODE = 'CONVERSATION_UNAVAILABLE';
const REFUSAL_PATTERN =
  /forbidden|blocked|not a participant|not matched|unmatched|no longer available/i;

export type ThreadStatus = 'connecting' | 'online' | 'offline';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const errorMessage = (err: any, fallback: string): string =>
  err?.response?.data?.message || err?.message || fallback;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const isRefusal = (err: any): boolean =>
  err?.response?.status === 403 ||
  (err instanceof SocketAckError &&
    (err.code === REFUSAL_CODE || REFUSAL_PATTERN.test(err.message)));

/** Newest-first list, de-duplicated by id. */
const mergeMessages = (current: Message[], incoming: Message[]): Message[] => {
  const seen = new Set(current.map((m) => m.id));
  const added = incoming.filter((m) => !seen.has(m.id));
  return [...current, ...added].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
};

export function useChatThread(conversationId: string, currentUserId?: string) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [status, setStatus] = useState<ThreadStatus>('connecting');
  const [isOtherTyping, setIsOtherTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const messagesRef = useRef<Message[]>([]);
  const typingExpireRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingIdleRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingSentRef = useRef(false);
  const blockedRef = useRef(false);
  const joinedRef = useRef(false);
  const boundSocketRef = useRef<Socket | null>(null);
  const attachRef = useRef<() => Promise<void>>(async () => undefined);
  messagesRef.current = messages;

  const block = useCallback((reason: string) => {
    blockedRef.current = true;
    setBlockedReason(reason);
  }, []);

  const markUnreadAsRead = useCallback(
    (list: Message[]) => {
      const sock = socketRef.current;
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

  const loadHistory = useCallback(async () => {
    try {
      const page = await chatApi.getMessages(conversationId, PAGE_SIZE);
      setMessages((prev) => mergeMessages(prev, page));
      setHasMore((prevHasMore) => (messagesRef.current.length === 0 ? page.length >= PAGE_SIZE : prevHasMore));
      markUnreadAsRead(page);
    } catch (err) {
      if (isRefusal(err)) block(errorMessage(err, 'This conversation is not available.'));
      else setError(errorMessage(err, 'Failed to load messages'));
    } finally {
      setIsLoading(false);
    }
  }, [conversationId, block, markUnreadAsRead]);

  const loadMore = useCallback(async () => {
    const list = messagesRef.current;
    if (!PAGINATION_ENABLED || isLoadingMore || !hasMore || list.length === 0) return;
    setIsLoadingMore(true);
    try {
      const oldest = list[list.length - 1];
      const page = await chatApi.getMessages(conversationId, PAGE_SIZE, oldest.id);
      setMessages((prev) => mergeMessages(prev, page));
      setHasMore(page.length >= PAGE_SIZE);
    } catch {
      // keep hasMore so the user can retry by scrolling again
    } finally {
      setIsLoadingMore(false);
    }
  }, [conversationId, hasMore, isLoadingMore]);

  // Socket lifecycle
  useEffect(() => {
    let cancelled = false;
    let joinRetry: ReturnType<typeof setTimeout> | null = null;
    let joinAttempts = 0;

    const join = async (sock: Socket) => {
      joinedRef.current = false;
      if (joinRetry) {
        clearTimeout(joinRetry);
        joinRetry = null;
      }
      try {
        await emitWithAck(sock, WS_EVENTS.JOIN_CONVERSATION, { conversationId });
      } catch (err) {
        if (cancelled || boundSocketRef.current !== sock) return;
        if (isRefusal(err)) {
          block(errorMessage(err, 'This conversation is not available.'));
        } else {
          // Timeout / transport / transient server error: not a refusal, so stay retryable.
          setStatus('offline');
          joinAttempts += 1;
          if (joinAttempts <= MAX_JOIN_RETRIES) {
            setError(errorMessage(err, "Couldn't join the conversation. Retrying..."));
            joinRetry = setTimeout(() => join(sock), JOIN_RETRY_MS * joinAttempts);
          } else {
            // Give up until the next reconnect or app foreground, which call join() again.
            setError("Couldn't join the conversation. Check your connection.");
          }
        }
        return;
      }
      if (cancelled || boundSocketRef.current !== sock) return;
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
      if (sock) join(sock);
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
    const onTyping = (p: { userId: string; isTyping: boolean; conversationId: string }) => {
      if (p.conversationId !== conversationId || p.userId === currentUserId) return;
      setIsOtherTyping(p.isTyping);
      if (typingExpireRef.current) clearTimeout(typingExpireRef.current);
      if (p.isTyping) {
        typingExpireRef.current = setTimeout(() => setIsOtherTyping(false), TYPING_EXPIRE_MS);
      }
    };
    const onServerError = (p: { message?: string } | string) => {
      const text = typeof p === 'string' ? p : p?.message ?? 'Chat error';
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
          sock.on(WS_EVENTS.USER_TYPING, onTyping);
          sock.on(WS_EVENTS.ERROR, onServerError);
        }
        if (sock.connected) {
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
      if (joinRetry) clearTimeout(joinRetry);
      if (typingExpireRef.current) clearTimeout(typingExpireRef.current);
      if (typingIdleRef.current) clearTimeout(typingIdleRef.current);
      const sock = boundSocketRef.current;
      if (sock?.connected) sock.emit(WS_EVENTS.LEAVE_CONVERSATION, { conversationId });
      unbind();
      joinedRef.current = false;
      // Leaving the thread closes the socket; the next thread reconnects lazily.
      disconnectChatSocket();
    };
  }, [conversationId, currentUserId, loadHistory, markUnreadAsRead, block]);

  // Initial history (works even while the socket is down)
  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  // Leave the room when the app is not active (so the server sends a push for new
  // messages instead of treating us as watching), and reconnect/rejoin on foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        const sock = socketRef.current;
        if (sock?.connected && joinedRef.current) {
          sock.emit(WS_EVENTS.LEAVE_CONVERSATION, { conversationId });
        }
        joinedRef.current = false;
        return;
      }
      if (joinedRef.current && socketRef.current?.connected) loadHistory();
      else attachRef.current();
    });
    return () => sub.remove();
  }, [conversationId, loadHistory]);


  const sendMessage = useCallback(
    async (content: string): Promise<boolean> => {
      const text = content.trim();
      const sock = socketRef.current;
      if (!text || blockedRef.current) return false;
      if (!sock?.connected || !joinedRef.current) {
        // No REST send endpoint exists, so sending requires the socket.
        setError("You're offline. Reconnecting...");
        return false;
      }
      try {
        const ack = await emitWithAck(sock, WS_EVENTS.SEND_MESSAGE, {
          conversationId,
          content: text,
        });
        if (ack.message) setMessages((prev) => mergeMessages(prev, [ack.message as Message]));
        setError(null);
        return true;
      } catch (err) {
        const msg = errorMessage(err, 'Failed to send message');
        if (isRefusal(err)) block(msg);
        else setError(msg);
        return false;
      }
    },
    [conversationId, block]
  );

  const notifyTyping = useCallback(
    (isTyping: boolean) => {
      const sock = socketRef.current;
      if (!sock?.connected || blockedRef.current) return;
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
    isLoading,
    isLoadingMore,
    hasMore,
    status,
    isOtherTyping,
    error,
    blockedReason,
    loadMore,
    sendMessage,
    notifyTyping,
    clearError: () => setError(null),
  };
}
