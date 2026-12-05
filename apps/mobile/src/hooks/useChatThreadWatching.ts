/**
 * Foreground and focus tracking for useChatThread. The server pushes a new message unless
 * this socket is in the room AND reported foreground, so on every app state change we report
 * the state; leaving the room when not active is a secondary measure. Rejoin/reconnect on
 * foreground. Stacked threads: a thread under another screen must not stay in its room as
 * "watching", so it leaves on blur and rejoins on focus (same paths as background / foreground).
 */

import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { Message } from '../api';
import { WS_EVENTS } from '../services/chatSocket';
import { isForeground, reportAppState } from './chatThreadHelpers';
import type { ThreadRefs } from './useChatThreadState';

interface WatchingArgs {
  conversationId: string;
  refs: ThreadRefs;
  loadHistory: () => Promise<void>;
  markUnreadAsRead: (list: Message[]) => void;
  getForeground: () => boolean;
}

export function useChatThreadWatching({
  conversationId,
  refs,
  loadHistory,
  markUnreadAsRead,
  getForeground,
}: WatchingArgs): void {
  const navigation = useNavigation();

  // Stop watching: cancel a pending join retry and leave the room (an in-flight join
  // ack that lands later is undone in join()). Used on background and on blur.
  const stopWatching = useCallback(() => {
    if (refs.joinRetryRef.current) {
      clearTimeout(refs.joinRetryRef.current);
      refs.joinRetryRef.current = null;
    }
    const sock = refs.socketRef.current;
    if (sock?.connected) sock.emit(WS_EVENTS.LEAVE_CONVERSATION, { conversationId });
    refs.joinedRef.current = false;
  }, [conversationId, refs]);

  // Start watching again (foreground / focus): mark what arrived and was kept unread,
  // then catch up or rejoin.
  const resumeWatching = useCallback(() => {
    markUnreadAsRead(refs.messagesRef.current);
    if (refs.joinedRef.current && refs.socketRef.current?.connected) loadHistory().catch(() => undefined);
    else refs.attachRef.current();
  }, [loadHistory, markUnreadAsRead, refs]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const active = isForeground(state);
      refs.appActiveRef.current = active;
      const sock = refs.socketRef.current;
      if (sock?.connected) void reportAppState(sock, getForeground);

      if (!active) stopWatching();
      else if (refs.focusedRef.current) resumeWatching();
    });
    return () => sub.remove();
  }, [getForeground, stopWatching, resumeWatching, refs]);

  useEffect(() => {
    const offBlur = navigation.addListener('blur', () => {
      refs.focusedRef.current = false;
      stopWatching();
    });
    const offFocus = navigation.addListener('focus', () => {
      if (refs.focusedRef.current) return; // the initial focus: the mount flow already joins
      refs.focusedRef.current = true;
      if (refs.appActiveRef.current) resumeWatching();
    });
    return () => {
      offBlur();
      offFocus();
    };
  }, [navigation, stopWatching, resumeWatching, refs]);
}
