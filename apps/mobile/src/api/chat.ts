/**
 * BeSync Chat API Service
 * REST endpoints for conversations and messages
 */

import apiClient from './client';
import type {
  Conversation,
  OtherParticipant,
  Message,
  CloseMessageKey,
  ConversationClosedPayload,
  YourTurnState,
  VoiceUploadSlot,
  ChatSettings,
} from './chatTypes';

export type {
  ConversationParticipant,
  Conversation,
  OtherParticipant,
  Message,
  CloseMessageKey,
  ConversationClosedPayload,
  YourTurnState,
  VoiceUploadSlot,
  ChatSettings,
} from './chatTypes';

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

/** Fixed goodbye messages of "Close kindly" (mirrors the server list). */
export const CLOSE_MESSAGE_KEYS: readonly {
  key: CloseMessageKey;
  /** Short option label for the sheet. */
  label: string;
  /** The goodbye the other person reads (English fallback of the server text). */
  message: string;
}[] = [
  {
    key: 'thanks_not_a_match',
    label: 'Thanks, but not a match',
    message:
      'Thank you for talking with me. I do not think we are a match, and I wish you all the best.',
  },
  {
    key: 'not_ready',
    label: 'Not ready right now',
    message:
      'Thank you for talking with me. I am not ready for this right now, and I wish you all the best.',
  },
  {
    key: 'met_someone',
    label: 'I met someone',
    message: 'Thank you for talking with me. I have met someone, and I wish you all the best.',
  },
];

/** The audio type of a voice message (AAC in .m4a); the upload URL is signed for it. */
export const VOICE_CONTENT_TYPE = 'audio/mp4';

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

  /** How many conversations wait for your answer, and the cap. */
  getYourTurn: async (): Promise<YourTurnState> => {
    const response = await apiClient.get<YourTurnState>('/chat/your-turn');
    return response.data;
  },

  /** Close a conversation kindly; the other person gets the fixed goodbye. 404 when already closed. */
  closeConversation: async (
    conversationId: string,
    messageKey?: CloseMessageKey
  ): Promise<ConversationClosedPayload> => {
    const response = await apiClient.post<ConversationClosedPayload>(
      `/chat/conversations/${conversationId}/close`,
      messageKey ? { messageKey } : {}
    );
    return response.data;
  },

  /** Asks for a private upload slot for a voice message of `durationSec` (1..60). */
  requestVoiceUpload: async (conversationId: string, durationSec: number): Promise<VoiceUploadSlot> => {
    const response = await apiClient.post<VoiceUploadSlot>(
      `/chat/conversations/${conversationId}/voice-upload`,
      { durationSec }
    );
    return response.data;
  },

  getSettings: async (): Promise<ChatSettings> => {
    const response = await apiClient.get<ChatSettings>('/chat/settings');
    return response.data;
  },

  updateSettings: async (settings: ChatSettings): Promise<ChatSettings> => {
    const response = await apiClient.patch<ChatSettings>('/chat/settings', settings);
    return response.data;
  },
};
