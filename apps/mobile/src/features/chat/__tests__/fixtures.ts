import type { Conversation, Message } from '../../../api/chat';

export const ME = 'me';
export const THEM = 'them';

export const message = (extra: Partial<Message> = {}): Message => ({
  id: 'm1',
  conversationId: 'c1',
  senderId: THEM,
  content: 'Hello',
  isVoiceNote: false,
  isRead: false,
  expiresAt: '2099-01-01T00:00:00.000Z',
  createdAt: '2026-11-29T10:00:00.000Z',
  ...extra,
});

export const conversation = (id: string, extra: Partial<Conversation> = {}): Conversation => ({
  id,
  matchId: `match-${id}`,
  participants: [
    { id: ME, name: 'Me', photoUrl: null },
    { id: `${THEM}-${id}`, name: `Person ${id}`, photoUrl: null },
  ],
  unreadCount: 0,
  createdAt: '2026-11-20T10:00:00.000Z',
  updatedAt: '2026-11-29T10:00:00.000Z',
  yourTurn: false,
  closed: false,
  closedAt: null,
  lastMessageAt: null,
  ...extra,
});

/** A conversation with a last message from them at `at`. */
export const talking = (id: string, at: string, extra: Partial<Conversation> = {}): Conversation =>
  conversation(id, {
    lastMessage: message({ id: `last-${id}`, conversationId: id, senderId: `${THEM}-${id}`, createdAt: at, content: `Hi from ${id}` }),
    lastMessageAt: at,
    ...extra,
  });
