/**
 * Socket lifecycle for useChatThread: attach to the shared chat socket, join the
 * conversation (with retries), listen to its events, and leave and disconnect on unmount.
 */

import { useEffect } from 'react';
import type { Socket } from 'socket.io-client';
import type { Message } from '../api';
import { t } from '../i18n';
import { getChatSocket, disconnectChatSocket, emitWithAck, WS_EVENTS } from '../services/chatSocket';
import {
  JOIN_RETRY_MS,
  MAX_JOIN_RETRIES,
  UNAVAILABLE_REASON,
  reportAppState,
  errorMessage,
  isRefusal,
} from './chatThreadHelpers';
import { bindListeners, createThreadEventListeners, unbindListeners } from './chatThreadSocketEvents';
import type { ThreadRefs, ThreadSetters } from './useChatThreadState';

interface SocketArgs {
  conversationId: string;
  currentUserId: string | undefined;
  refs: ThreadRefs;
  set: ThreadSetters;
  loadHistory: () => Promise<void>;
  markUnreadAsRead: (list: Message[]) => void;
  block: (reason: string) => void;
  /** Joined (and counted as watching) only while the app is active AND this screen is focused. */
  canWatch: () => boolean;
  getForeground: () => boolean;
}

const IGNORE = () => undefined;

export function useChatThreadSocket(args: SocketArgs): void {
  const { conversationId, currentUserId, refs, set } = args;
  const { loadHistory, markUnreadAsRead, block, canWatch, getForeground } = args;
  useEffect(() => {
    const { boundSocketRef, joinRetryRef, joinedRef } = refs;
    let cancelled = false;
    let joinAttempts = 0;

    const clearJoinRetry = () => {
      if (joinRetryRef.current) {
        clearTimeout(joinRetryRef.current);
        joinRetryRef.current = null;
      }
    };

    async function join(sock: Socket): Promise<void> {
      joinedRef.current = false;
      clearJoinRetry();
      // Never join while the app is not active or this screen is covered (reconnects and
      // retries can fire in the background); foreground / focus join again.
      if (!canWatch()) return;
      try {
        // The join carries the app state; the server applies it only if the join succeeds.
        await emitWithAck(sock, WS_EVENTS.JOIN_CONVERSATION, {
          conversationId,
          foreground: refs.appActiveRef.current,
        });
      } catch (err) {
        if (cancelled || boundSocketRef.current !== sock) return;
        if (!canWatch()) return; // backgrounded / covered meanwhile: no retry loop
        onJoinFailed(sock, err);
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
      refs.blockedRef.current = false;
      joinedRef.current = true;
      set.setBlockedReason(null);
      set.setError(null);
      set.setStatus('online');
      // Catch up on anything missed while disconnected.
      // loadHistory handles its own failures; the catch only keeps a rejection from going unhandled.
      loadHistory().catch(IGNORE);
    }

    // A failed join: a refusal blocks the thread, anything else retries with backoff.
    function onJoinFailed(sock: Socket, err: unknown): void {
      if (isRefusal(err)) {
        block(errorMessage(err, UNAVAILABLE_REASON));
        return;
      }
      // Timeout / transport / transient server error: not a refusal, so stay retryable.
      set.setStatus('offline');
      joinAttempts += 1;
      if (joinAttempts <= MAX_JOIN_RETRIES) {
        set.setError(errorMessage(err, t('errors.chat.joinRetrying')));
        joinRetryRef.current = setTimeout(() => join(sock), JOIN_RETRY_MS * joinAttempts);
      } else {
        // Give up until the next reconnect or app foreground, which call join() again.
        set.setError(t('errors.chat.joinFailed'));
      }
    }

    const onConnect = () => {
      const sock = boundSocketRef.current;
      joinAttempts = 0; // a fresh connection gets a fresh retry budget
      if (sock) {
        // A new server-side socket starts with foreground=false. Report the state (acked,
        // retried) and join; the join carries the state too, so neither can be lost.
        void reportAppState(sock, getForeground);
        join(sock).catch(IGNORE);
      }
    };
    const onDisconnect = () => {
      joinedRef.current = false;
      set.setStatus('offline');
    };
    const listeners = [
      ['connect', onConnect],
      ['disconnect', onDisconnect],
      ['connect_error', onDisconnect],
      ...createThreadEventListeners({ conversationId, currentUserId, refs, set, markUnreadAsRead, block }),
    ] as const;

    const unbind = () => {
      const old = boundSocketRef.current;
      if (!old) return;
      unbindListeners(old, listeners);
      boundSocketRef.current = null;
      refs.socketRef.current = null;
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
          refs.socketRef.current = sock;
          bindListeners(sock, listeners);
        }
        if (sock.connected) {
          // Already connected (shared socket): no 'connect' event will report the state.
          void reportAppState(sock, getForeground);
          join(sock).catch(IGNORE);
        } else {
          set.setStatus('connecting');
          sock.connect();
        }
      } catch {
        set.setStatus('offline');
      }
    };
    refs.attachRef.current = attach;
    attach().catch(IGNORE);

    return () => {
      cancelled = true;
      clearJoinRetry();
      if (refs.typingExpireRef.current) clearTimeout(refs.typingExpireRef.current);
      if (refs.typingIdleRef.current) clearTimeout(refs.typingIdleRef.current);
      const sock = boundSocketRef.current;
      if (sock?.connected) sock.emit(WS_EVENTS.LEAVE_CONVERSATION, { conversationId });
      unbind();
      joinedRef.current = false;
      // Leaving the thread closes the socket; the next thread reconnects lazily.
      disconnectChatSocket();
    };
  }, [conversationId, currentUserId, loadHistory, markUnreadAsRead, block, canWatch, getForeground, refs, set]);
}
