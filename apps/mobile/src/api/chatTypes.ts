/**
 * Types of the chat REST API (conversations, messages, close kindly, voice upload, settings).
 * Re-exported by `chat.ts`; import them from there.
 */
import type { OpeningContext } from './discover';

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
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
  /** The other person wrote last and you have not answered (counts toward the your-turn cap). */
  yourTurn: boolean;
  /** Closed kindly by one of you: read-only. */
  closed: boolean;
  closedAt: string | null;
  lastMessageAt: string | null;
  /** The like note / target that started this match, when there was one. */
  openingContext?: OpeningContext;
}

export interface OtherParticipant {
  id: string | null;
  name: string;
  photoUrl: string | null;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  isVoiceNote: boolean;
  isRead: boolean;
  expiresAt: string;
  createdAt: string;
  /** Key of a fixed system message (close kindly, date plan); `content` is its English fallback. */
  systemKey?: string | null;
  /** What a system message is about (the date plan id). */
  systemRef?: string | null;
  /** For date_cancelled: the reason key the person chose. */
  systemReason?: string | null;
  /** Voice message: presigned playback URL (about 1 h), absent when it could not be signed. */
  voiceUrl?: string;
  voiceDurationSec?: number;
}

/** Fixed goodbye messages of "Close kindly" (mirrors the server list). */
export type CloseMessageKey = 'thanks_not_a_match' | 'not_ready' | 'met_someone';

/** Result of closing a conversation; also the payload of the `conversation_closed` socket event. */
export interface ConversationClosedPayload {
  conversationId: string;
  closedBy: string;
  message: Message;
}

export interface YourTurnState {
  yourTurnCount: number;
  yourTurnCap: number;
}

/** Result of asking for a voice upload slot: PUT the file to `uploadUrl`, then send `voiceKey`. */
export interface VoiceUploadSlot {
  voiceKey: string;
  uploadUrl: string;
  expiresIn: number;
}

export interface ChatSettings {
  readReceipts: boolean;
}
