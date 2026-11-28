/**
 * Pure grouping of the conversation list into the Chats screen sections:
 * new matches (no message yet) / your turn / their turn / closed (read-only, last).
 */

import type { Conversation } from '../../api/chat';

const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * A chat with no new message for this long is "quiet": it offers Close kindly (and Reply when it
 * is your turn). Same as QUIET_REMINDER_AFTER_DAYS in
 * services/core-api/src/domains/communication/services/your-turn.service.ts; keep them equal.
 */
export const QUIET_AFTER_DAYS = 5;

export type ConversationSection = 'yourTurn' | 'theirTurn' | 'closed';

export interface ConversationSections {
  newMatches: Conversation[];
  yourTurn: Conversation[];
  theirTurn: Conversation[];
  closed: Conversation[];
}

export type ChatListItem =
  | { type: 'newMatches'; key: string; conversations: Conversation[] }
  | { type: 'yourTurnHeader'; key: string }
  | { type: 'header'; key: string; title: string }
  | {
      type: 'conversation';
      key: string;
      conversation: Conversation;
      section: ConversationSection;
      quiet: boolean;
    };

const lastActivity = (c: Conversation): number =>
  Date.parse(c.lastMessageAt ?? c.lastMessage?.createdAt ?? c.updatedAt ?? c.createdAt) || 0;

const byActivityDesc = (a: Conversation, b: Conversation): number => lastActivity(b) - lastActivity(a);

const hasMessages = (c: Conversation): boolean => !!c.lastMessage || !!c.lastMessageAt;

export function sectionConversations(list: readonly Conversation[]): ConversationSections {
  const open = list.filter((c) => !c.closed);
  return {
    newMatches: open.filter((c) => !hasMessages(c)).sort(byActivityDesc),
    yourTurn: open.filter((c) => hasMessages(c) && c.yourTurn).sort(byActivityDesc),
    theirTurn: open.filter((c) => hasMessages(c) && !c.yourTurn).sort(byActivityDesc),
    closed: list.filter((c) => c.closed).sort(byActivityDesc),
  };
}

/** No message for QUIET_AFTER_DAYS: worth a gentle Reply or a kind close. */
export function isQuiet(c: Conversation, now: number = Date.now()): boolean {
  if (c.closed || !hasMessages(c)) return false;
  return now - lastActivity(c) >= QUIET_AFTER_DAYS * DAY_MS;
}

const rows = (
  list: Conversation[],
  section: ConversationSection,
  now: number
): ChatListItem[] =>
  list.map((conversation) => ({
    type: 'conversation' as const,
    key: conversation.id,
    conversation,
    section,
    quiet: section !== 'closed' && isQuiet(conversation, now),
  }));

/** Flat FlashList items: section headers and rows, empty sections left out. */
export function toListItems(sections: ConversationSections, now: number = Date.now()): ChatListItem[] {
  return [
    ...(sections.newMatches.length
      ? [{ type: 'newMatches' as const, key: 'new-matches', conversations: sections.newMatches }]
      : []),
    ...(sections.yourTurn.length ? [{ type: 'yourTurnHeader' as const, key: 'h-your-turn' }] : []),
    ...rows(sections.yourTurn, 'yourTurn', now),
    ...(sections.theirTurn.length
      ? [{ type: 'header' as const, key: 'h-their-turn', title: 'Their turn' }]
      : []),
    ...rows(sections.theirTurn, 'theirTurn', now),
    ...(sections.closed.length
      ? [{ type: 'header' as const, key: 'h-closed', title: 'Closed kindly' }]
      : []),
    ...rows(sections.closed, 'closed', now),
  ];
}

/** The list after closing one conversation: a new array, the closed one replaced, not mutated. */
export function markClosed(
  list: readonly Conversation[],
  conversationId: string,
  closedAt: string = new Date().toISOString()
): Conversation[] {
  return list.map((c) =>
    c.id === conversationId ? { ...c, closed: true, closedAt, yourTurn: false } : c
  );
}

const pad = (n: number): string => String(n).padStart(2, '0');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Row time: "14:05" today, "Yesterday", else "5 Dec" (device time). */
export function formatListTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (date.getTime() >= startOfToday) return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  if (date.getTime() >= startOfToday - DAY_MS) return 'Yesterday';
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
}
