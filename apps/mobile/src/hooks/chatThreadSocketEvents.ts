/**
 * The conversation events useChatThread listens to on the shared chat socket: messages,
 * close, date plan updates, typing and server errors.
 */

import type { Socket } from 'socket.io-client';
import type { Message } from '../api';
import type { ConversationClosedPayload } from '../api/chat';
import { WS_EVENTS } from '../services/chatSocket';
import { CLOSED_CODE, REFUSAL_PATTERN, TYPING_EXPIRE_MS, mergeMessages } from './chatThreadHelpers';
import type { DatePlanUpdatedPayload } from './chatThreadHelpers';
import type { ThreadRefs, ThreadSetters } from './useChatThreadState';

interface ThreadEventArgs {
  conversationId: string;
  currentUserId: string | undefined;
  refs: ThreadRefs;
  set: ThreadSetters;
  markUnreadAsRead: (list: Message[]) => void;
  block: (reason: string) => void;
}

type Listener = Parameters<Socket['on']>[1];
export type ThreadListeners = ReadonlyArray<readonly [string, Listener]>;

/** Event name → listener, for the thread's conversation only. */
export function createThreadEventListeners({
  conversationId,
  currentUserId,
  refs,
  set,
  markUnreadAsRead,
  block,
}: ThreadEventArgs): ThreadListeners {
  const onNewMessage = (msg: Message) => {
    if (msg.conversationId !== conversationId) return;
    set.setMessages((prev) => mergeMessages(prev, [msg]));
    if (msg.senderId !== currentUserId) markUnreadAsRead([msg]);
  };
  const onConversationClosed = (payload: ConversationClosedPayload) => {
    if (payload?.conversationId !== conversationId) return;
    set.setClosedLive(true);
    if (payload.message) {
      set.setMessages((prev) => mergeMessages(prev, [payload.message]));
      if (payload.message.senderId !== currentUserId) markUnreadAsRead([payload.message]);
    }
  };
  // date_plan_updated reaches every socket of both users, so it is filtered by conversation.
  const onDatePlanUpdated = (payload: DatePlanUpdatedPayload) => {
    if (payload?.conversationId !== conversationId || !payload.message) return;
    const { message } = payload;
    set.setMessages((prev) => mergeMessages(prev, [message]));
    if (message.senderId !== currentUserId) markUnreadAsRead([message]);
  };
  const onTyping = (p: { userId: string; isTyping: boolean; conversationId: string }) => {
    if (p.conversationId !== conversationId || p.userId === currentUserId) return;
    set.setIsOtherTyping(p.isTyping);
    if (refs.typingExpireRef.current) clearTimeout(refs.typingExpireRef.current);
    if (p.isTyping) {
      refs.typingExpireRef.current = setTimeout(() => set.setIsOtherTyping(false), TYPING_EXPIRE_MS);
    }
  };
  const onServerError = (p: { message?: string; code?: string } | string) => {
    if (typeof p !== 'string' && p?.code === CLOSED_CODE) {
      set.setClosedLive(true);
      return;
    }
    const text = typeof p === 'string' ? p : (p?.message ?? 'Chat error');
    if (REFUSAL_PATTERN.test(text)) block(text);
    else set.setError(text);
  };
  return [
    [WS_EVENTS.NEW_MESSAGE, onNewMessage],
    [WS_EVENTS.CONVERSATION_CLOSED, onConversationClosed],
    [WS_EVENTS.DATE_PLAN_UPDATED, onDatePlanUpdated],
    [WS_EVENTS.USER_TYPING, onTyping],
    [WS_EVENTS.ERROR, onServerError],
  ];
}

export function bindListeners(sock: Socket, listeners: ThreadListeners): void {
  listeners.forEach(([event, listener]) => sock.on(event, listener));
}

export function unbindListeners(sock: Socket, listeners: ThreadListeners): void {
  listeners.forEach(([event, listener]) => sock.off(event, listener));
}
