/**
 * Reconnect catch-up for useChatThread: the newest page, plus the pages between it and what
 * the list already holds.
 */

import { chatApi, Message } from '../api';
import { PAGE_SIZE, MAX_GAP_PAGES } from './chatThreadHelpers';
import type { CatchUp } from './chatThreadHelpers';

/**
 * Newest page, plus (on a reconnect) the pages between it and what we already had.
 * Paging runs from the oldest message backwards, so a hole between the old newest
 * message and a fresh newest page would never be filled by loadMore. We therefore keep
 * fetching older pages (server keyset `before`) until one contains a known message or
 * a short page proves the start of the thread. Past MAX_GAP_PAGES the list is reset to
 * the newest page instead and normal paging fills backwards (hasMore stays true).
 */
export async function fetchCatchUp(
  conversationId: string,
  held: readonly Message[],
  isCurrent: () => boolean
): Promise<CatchUp> {
  const known = new Set(held.map((m) => m.id));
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
      last = await chatApi.getMessages(conversationId, PAGE_SIZE, last.at(-1)?.id);
    } catch (error_) {
      // Keep what was collected: resetting to it leaves no hole, and paging goes on.
      return { page: collected, reset: true, known, failure: error_ };
    }
    collected = [...collected, ...last];
  }
}
