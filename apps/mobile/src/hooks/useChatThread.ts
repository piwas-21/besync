/**
 * useChatThread
 * History (paginated), realtime send/receive, read marking, typing indicator,
 * reconnect on app foreground. Handles server refusals (blocked/unmatched).
 *
 * The parts live next to it: useChatThreadState (state and shared refs),
 * useChatThreadHistory, useChatThreadSocket, useChatThreadWatching and useChatThreadSend.
 */

import { useCallback, useEffect, useMemo } from 'react';
import { CLOSE_SYSTEM_KEYS } from './chatThreadHelpers';
import { useChatThreadState } from './useChatThreadState';
import { useChatThreadHistory } from './useChatThreadHistory';
import { useChatThreadSocket } from './useChatThreadSocket';
import { useChatThreadWatching } from './useChatThreadWatching';
import { useChatThreadSend } from './useChatThreadSend';

export { MAX_GAP_PAGES, MAX_JOIN_RETRIES } from './chatThreadHelpers';
export type { ThreadStatus } from './chatThreadHelpers';

/**
 * @param initiallyClosed the conversation is already closed (from the list); the hook also
 * learns it from the live `conversation_closed` event, a refused send and the history itself.
 */
export function useChatThread(
  conversationId: string,
  currentUserId?: string,
  initiallyClosed = false
) {
  const { state, set, refs } = useChatThreadState(conversationId);
  const { messages, closedLive, hasMore } = state;
  refs.conversationRef.current = conversationId;
  const getForeground = useCallback(() => refs.appActiveRef.current, [refs]);
  // Joined (and counted as watching) only while the app is active AND this screen is focused.
  const canWatch = useCallback(() => refs.appActiveRef.current && refs.focusedRef.current, [refs]);
  refs.messagesRef.current = messages;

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
  refs.closedRef.current = closed;

  const block = useCallback(
    (reason: string) => {
      refs.blockedRef.current = true;
      set.setBlockedReason(reason);
    },
    [refs, set]
  );

  const { markUnreadAsRead, loadHistory, loadMore } = useChatThreadHistory({
    conversationId,
    currentUserId,
    hasMore,
    refs,
    set,
    block,
  });

  useEffect(() => {
    refs.mountedRef.current = true;
    return () => {
      refs.mountedRef.current = false;
    };
  }, [refs]);

  useChatThreadSocket({
    conversationId,
    currentUserId,
    refs,
    set,
    loadHistory,
    markUnreadAsRead,
    block,
    canWatch,
    getForeground,
  });

  // A live "closed" belongs to one conversation.
  useEffect(() => {
    set.setClosedLive(false);
  }, [conversationId, set]);

  // Initial history (works even while the socket is down)
  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  useChatThreadWatching({ conversationId, refs, loadHistory, markUnreadAsRead, getForeground });

  const { sendMessage, sendVoiceMessage, notifyTyping } = useChatThreadSend({
    conversationId,
    refs,
    set,
    block,
  });

  return {
    messages,
    closed,
    isLoading: state.isLoading,
    isLoadingMore: state.isLoadingMore,
    hasMore,
    status: state.status,
    isOtherTyping: state.isOtherTyping,
    error: state.error,
    blockedReason: state.blockedReason,
    loadMore,
    sendMessage,
    sendVoiceMessage,
    notifyTyping,
    clearError: () => set.setError(null),
  };
}
