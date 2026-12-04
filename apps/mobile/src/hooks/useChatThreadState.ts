/**
 * State and refs shared by the parts of useChatThread. The `set` and `refs` objects keep
 * one identity for the hook's lifetime, so callbacks that use them stay stable.
 */

import { useRef, useState } from 'react';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { AppState } from 'react-native';
import type { Socket } from 'socket.io-client';
import type { Message } from '../api';
import { isForeground } from './chatThreadHelpers';
import type { ThreadStatus } from './chatThreadHelpers';

type Setter<T> = Dispatch<SetStateAction<T>>;
type Timer = ReturnType<typeof setTimeout> | null;

export interface ThreadSetters {
  setMessages: Setter<Message[]>;
  setClosedLive: Setter<boolean>;
  setIsLoading: Setter<boolean>;
  setIsLoadingMore: Setter<boolean>;
  setHasMore: Setter<boolean>;
  setStatus: Setter<ThreadStatus>;
  setIsOtherTyping: Setter<boolean>;
  setError: Setter<string | null>;
  setBlockedReason: Setter<string | null>;
}

export interface ThreadRefs {
  socketRef: MutableRefObject<Socket | null>;
  messagesRef: MutableRefObject<Message[]>;
  loadingMoreRef: MutableRefObject<boolean>;
  /**
   * List generation: bumped when a catch-up resets the list. A loadMore whose generation
   * changed while awaiting discards its result (it belongs to the old list); a loadMore
   * across a non-reset catch-up still merges, since its older page is still valid.
   */
  generationRef: MutableRefObject<number>;
  /** At most one loadHistory per conversation at a time (join retry + reconnect overlap). */
  historyInFlightRef: MutableRefObject<{ conversationId: string; catchUp: boolean } | null>;
  /**
   * A loadHistory asked for while one runs (e.g. a reconnect mid catch-up) runs once more
   * afterwards, so messages sent during the disconnect are not lost at the top of the list.
   */
  historyRerunRef: MutableRefObject<boolean>;
  loadHistoryRef: MutableRefObject<(() => Promise<void>) | null>;
  mountedRef: MutableRefObject<boolean>;
  conversationRef: MutableRefObject<string>;
  typingExpireRef: MutableRefObject<Timer>;
  typingIdleRef: MutableRefObject<Timer>;
  isTypingSentRef: MutableRefObject<boolean>;
  blockedRef: MutableRefObject<boolean>;
  joinedRef: MutableRefObject<boolean>;
  boundSocketRef: MutableRefObject<Socket | null>;
  attachRef: MutableRefObject<() => Promise<void>>;
  joinRetryRef: MutableRefObject<Timer>;
  /** Seeded from the real state; kept current by the AppState listener. */
  appActiveRef: MutableRefObject<boolean>;
  /** False while another screen is on top of this thread (stacked threads). */
  focusedRef: MutableRefObject<boolean>;
  /** Read-only state as a ref, so sendMessage / notifyTyping keep their identity. */
  closedRef: MutableRefObject<boolean>;
}

export function useChatThreadState(conversationId: string) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [closedLive, setClosedLive] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [status, setStatus] = useState<ThreadStatus>('connecting');
  const [isOtherTyping, setIsOtherTyping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);

  const setters = useRef<ThreadSetters>({
    setMessages,
    setClosedLive,
    setIsLoading,
    setIsLoadingMore,
    setHasMore,
    setStatus,
    setIsOtherTyping,
    setError,
    setBlockedReason,
  }).current;

  const refs = useRef<ThreadRefs | null>(null);
  refs.current ??= {
    socketRef: { current: null },
    messagesRef: { current: [] },
    loadingMoreRef: { current: false },
    generationRef: { current: 0 },
    historyInFlightRef: { current: null },
    historyRerunRef: { current: false },
    loadHistoryRef: { current: null },
    mountedRef: { current: true },
    conversationRef: { current: conversationId },
    typingExpireRef: { current: null },
    typingIdleRef: { current: null },
    isTypingSentRef: { current: false },
    blockedRef: { current: false },
    joinedRef: { current: false },
    boundSocketRef: { current: null },
    attachRef: { current: () => Promise.resolve() },
    joinRetryRef: { current: null },
    appActiveRef: { current: isForeground(AppState.currentState) },
    focusedRef: { current: true },
    closedRef: { current: false },
  };

  return {
    state: {
      messages,
      closedLive,
      isLoading,
      isLoadingMore,
      hasMore,
      status,
      isOtherTyping,
      error,
      blockedReason,
    },
    set: setters,
    refs: refs.current,
  };
}
