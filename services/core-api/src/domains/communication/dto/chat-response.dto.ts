/**
 * Chat DTOs: responses (messages, read receipts, conversations)
 *
 * @module Communication/Chat
 */

export class MessageResponseDto {
  id!: string;
  conversationId!: string;
  senderId!: string;
  content!: string;
  isVoiceNote!: boolean;
  /** Already masked for the reader: false for the sender unless both have read receipts on. */
  isRead!: boolean;
  /** T-121: presigned GET (1 h) of a voice message; absent for text. */
  voiceUrl?: string;
  /** T-121: voice message length in seconds. */
  voiceDurationSec?: number;
  createdAt!: Date;
  expiresAt!: Date;
  /** T-073: key of a fixed system message (close kindly); `content` is its English fallback. */
  systemKey?: string | null;
  /** T-071: what a system message is about (the date plan id). */
  systemRef?: string | null;
  /** T-071: for date_cancelled, the reason key the person chose. */
  systemReason?: string | null;
}

/** Read receipt pushed on the `message_read` event. */
export class MessageReadReceiptDto {
  conversationId!: string;
  messageId!: string;
  readerId!: string;
}

/** What the service returns when a message flipped to read; senderId routes the event only. */
export class MessageReadResultDto extends MessageReadReceiptDto {
  senderId!: string;
}

/** Participant summary on a conversation. Never contains an email address. */
export class ConversationParticipantDto {
  id!: string;
  name!: string | null;
  photoUrl!: string | null;
}

export class ConversationResponseDto {
  id!: string;
  matchId!: string;
  participants!: ConversationParticipantDto[];
  lastMessage?: MessageResponseDto;
  unreadCount!: number;
  createdAt!: Date;
  updatedAt!: Date;
  /** T-073: the latest message is from the other person (a reply is owed). */
  yourTurn!: boolean;
  /** Closed kindly: stays listed and readable, no new messages. */
  closed!: boolean;
  /** When it was closed (the goodbye message), null while open. */
  closedAt!: Date | null;
  /** T-073: createdAt of the latest message, null for a conversation without messages. */
  lastMessageAt!: Date | null;
  /** T-070: the note (and what it was about) that started this match. Public note only. */
  openingContext?: {
    fromUserId: string;
    note: string;
    target: { type: string; id: string | null } | null;
    /** T-218: the liked photo or prompt itself, when it still exists. */
    item?:
      | { type: 'photo'; url: string }
      | { type: 'prompt'; question: string; answer: string }
      | { type: 'voice'; question: string };
    /** T-225: 'signal' when the pair matched through an accepted Sync Signal. Absent for likes. */
    source?: 'like' | 'signal';
  };
}
