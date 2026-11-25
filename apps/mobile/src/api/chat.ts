/**
 * BeSync Chat API Service
 * REST endpoints for conversations and messages
 */

import apiClient from './client';

// Types

/**
 * The server currently returns participants as plain user ids (string[]).
 * T-010 will return the other participant's profile ({ id, name, photoUrl }).
 * Both shapes are accepted so the list never crashes during the transition.
 */
export type ConversationParticipant =
  | string
  | { id: string; name?: string | null; photoUrl?: string | null };

export interface Conversation {
  id: string;
  matchId: string;
  participants: ConversationParticipant[];
  lastMessage?: Message;
  createdAt: string;
  updatedAt: string;
}

export interface OtherParticipant {
  id: string | null;
  name: string;
  photoUrl: string | null;
}

const FALLBACK_NAME = 'Your match';

/** Resolves the participant who is not the current user, without throwing. */
export const getOtherParticipant = (
  conversation: Conversation,
  currentUserId: string | undefined,
): OtherParticipant => {
  if (!currentUserId) {
    // Without a known current user we cannot tell which participant is the other one.
    return { id: null, name: FALLBACK_NAME, photoUrl: null };
  }
  const other = (conversation.participants ?? [])
    .map((p) => (typeof p === 'string' ? { id: p } : p))
    .find((p) => p && p.id !== currentUserId) as
    | { id: string; name?: string | null; photoUrl?: string | null }
    | undefined;

  return {
    id: other?.id ?? null,
    name: other?.name?.trim() || FALLBACK_NAME,
    photoUrl: other?.photoUrl ?? null,
  };
};

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  isVoiceNote: boolean;
  isRead: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface SendMessageData {
  conversationId: string;
  content: string;
  isVoiceNote?: boolean;
}

// Chat API Functions
export const chatApi = {
  /**
   * Get all conversations for the current user
   */
  getConversations: async (): Promise<Conversation[]> => {
    const response = await apiClient.get<Conversation[]>('/chat/conversations');
    return response.data;
  },

  /**
   * Get messages in a conversation
   */
  getMessages: async (
    conversationId: string,
    limit: number = 50,
    before?: string
  ): Promise<Message[]> => {
    const params = new URLSearchParams({ limit: limit.toString() });
    if (before) params.append('before', before);
    
    const response = await apiClient.get<Message[]>(
      `/chat/conversations/${conversationId}/messages?${params}`
    );
    return response.data;
  },

  /**
   * Create a new conversation for a match
   */
  createConversation: async (matchId: string): Promise<{ conversationId: string }> => {
    const response = await apiClient.post<{ conversationId: string }>(
      `/chat/conversations/${matchId}`
    );
    return response.data;
  },
};

export default chatApi;
