/**
 * The last conversation list the Chats screen loaded, kept in memory so the thread can show
 * the opening context and the closed state without new route params (navigation/types.ts
 * stays as it is). A thread opened from a push tap falls back to fetching the list once.
 */

import { useEffect, useState } from 'react';
import { chatApi, type Conversation } from '../../api/chat';

let remembered: ReadonlyMap<string, Conversation> = new Map();

export function rememberConversations(list: readonly Conversation[]): void {
  remembered = new Map(list.map((c) => [c.id, c]));
}

/** Every remembered conversation (a new array). */
export function recallConversations(): Conversation[] {
  return [...remembered.values()];
}

export function recallConversation(id: string): Conversation | null {
  return remembered.get(id) ?? null;
}

/** The conversation behind a thread: from memory, else from the list endpoint (errors ignored). */
export function useThreadConversation(conversationId: string): Conversation | null {
  const [conversation, setConversation] = useState<Conversation | null>(() =>
    recallConversation(conversationId)
  );

  useEffect(() => {
    let active = true;
    const known = recallConversation(conversationId);
    setConversation(known);
    if (!known) {
      chatApi
        .getConversations()
        .then((list) => {
          rememberConversations(list);
          if (active) setConversation(recallConversation(conversationId));
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, [conversationId]);

  return conversation;
}
