/**
 * History for useChatThread: read marking, the (catch-up) history load and older pages.
 */

import { useCallback } from 'react';
import { chatApi, Message } from '../api';
import { t } from '../i18n';
import { emitWithAck, WS_EVENTS } from '../services/chatSocket';
import {
  PAGE_SIZE,
  UNAVAILABLE_REASON,
  errorMessage,
  isRefusal,
  isPermanentClientError,
  compareNewestFirst,
  mergeMessages,
} from './chatThreadHelpers';
import { fetchCatchUp } from './chatThreadCatchUp';
import type { ThreadRefs, ThreadSetters } from './useChatThreadState';

interface HistoryArgs {
  conversationId: string;
  currentUserId: string | undefined;
  hasMore: boolean;
  refs: ThreadRefs;
  set: ThreadSetters;
  block: (reason: string) => void;
}

type CatchUpResult = Awaited<ReturnType<typeof fetchCatchUp>>;

/** Puts a catch-up result into the list: a reset replaces it, otherwise the page is merged in. */
function applyCatchUpPage(
  { page, reset, known }: CatchUpResult,
  wasEmpty: boolean,
  refs: ThreadRefs,
  set: ThreadSetters
): void {
  if (reset) {
    // Keep live arrivals (not held when the catch-up began) and anything newer.
    set.setMessages((prev) =>
      mergeMessages(
        page,
        prev.filter((m) => !known.has(m.id) || compareNewestFirst(m, page[0]) < 0)
      )
    );
    refs.generationRef.current += 1; // a loadMore in flight belongs to the old list
    set.setHasMore(true);
  } else {
    set.setMessages((prev) => mergeMessages(prev, page));
    set.setHasMore((prevHasMore) => (wasEmpty ? page.length >= PAGE_SIZE : prevHasMore));
  }
}

export function useChatThreadHistory({ conversationId, currentUserId, hasMore, refs, set, block }: HistoryArgs) {
  const markUnreadAsRead = useCallback(
    (list: Message[]) => {
      const sock = refs.socketRef.current;
      // Not while backgrounded: the messages stay unread until the next foreground.
      if (!refs.appActiveRef.current) return;
      if (!sock?.connected || !currentUserId || refs.blockedRef.current) return;
      const unread = list.filter((m) => !m.isRead && m.senderId !== currentUserId);
      if (unread.length === 0) return;
      const ids = new Set(unread.map((m) => m.id));
      set.setMessages((prev) => prev.map((m) => (ids.has(m.id) ? { ...m, isRead: true } : m)));
      unread.forEach((m) => {
        emitWithAck(sock, WS_EVENTS.MARK_READ, { messageId: m.id }).catch(() => undefined);
      });
    },
    [currentUserId, refs, set]
  );

  const loadHistory = useCallback(async () => {
    const { historyInFlightRef, historyRerunRef, messagesRef, mountedRef, conversationRef } = refs;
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
      const result = await fetchCatchUp(conversationId, messagesRef.current, isCurrent);
      const { page, failure, stale: abandoned } = result;
      if (abandoned || !isCurrent()) {
        stale = true;
        return;
      }
      applyCatchUpPage(result, wasEmpty, refs, set);
      markUnreadAsRead(page);
      if (failure) throw failure;
    } catch (err) {
      if (!isCurrent()) {
        stale = true;
        return;
      }
      if (isRefusal(err)) block(errorMessage(err, UNAVAILABLE_REASON));
      else set.setError(errorMessage(err, t('errors.chat.loadMessages')));
    } finally {
      if (historyInFlightRef.current === token) historyInFlightRef.current = null;
      if (!stale) set.setIsLoading(false);
      if (historyRerunRef.current && isCurrent()) {
        historyRerunRef.current = false;
        void refs.loadHistoryRef.current?.();
      }
    }
  }, [conversationId, block, markUnreadAsRead, refs, set]);
  refs.loadHistoryRef.current = loadHistory;

  const loadMore = useCallback(async () => {
    const { messagesRef, loadingMoreRef, historyInFlightRef, generationRef, mountedRef, conversationRef } = refs;
    const list = messagesRef.current;
    // A ref, not state: two onEndReached calls before a re-render must send one request.
    if (loadingMoreRef.current || !hasMore || list.length === 0) return;
    if (historyInFlightRef.current?.conversationId === conversationId) return; // catch-up runs
    loadingMoreRef.current = true;
    set.setIsLoadingMore(true);
    const generation = generationRef.current;
    const isCurrent = () =>
      mountedRef.current &&
      conversationRef.current === conversationId &&
      generationRef.current === generation;
    try {
      const oldest = list.at(-1);
      const page = await chatApi.getMessages(conversationId, PAGE_SIZE, oldest?.id);
      // The list was replaced or reloaded meanwhile: this page no longer fits it.
      if (!isCurrent()) return;
      set.setMessages((prev) => mergeMessages(prev, page));
      set.setHasMore(page.length >= PAGE_SIZE);
    } catch (err) {
      // Network / 5xx: keep hasMore so scrolling again retries. Permanent 4xx: stop.
      if (isCurrent() && isPermanentClientError(err)) set.setHasMore(false);
    } finally {
      loadingMoreRef.current = false;
      if (mountedRef.current) set.setIsLoadingMore(false);
    }
  }, [conversationId, hasMore, refs, set]);

  return { markUnreadAsRead, loadHistory, loadMore };
}
