/**
 * Chat DTOs
 *
 * Data transfer objects for real-time chat communication
 *
 * @module Communication/Chat
 */

import {
  IsString,
  IsUUID,
  IsOptional,
  IsBoolean,
  MaxLength,
  IsNotEmpty,
  IsInt,
  Min,
  Max,
  IsDateString,
  IsIn,
  Matches,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Chat voice message limits (T-121 D3). */
export const MIN_VOICE_SECONDS = 1;
export const MAX_VOICE_SECONDS = 60;
export const MAX_VOICE_BYTES = 2 * 1024 * 1024;
export const VOICE_KEY_PATTERN =
  /^voice\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/chat-upload\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.m4a$/i;

export class SendMessageDto {
  @ApiProperty({ description: 'Conversation ID (UUID)' })
  @IsUUID()
  conversationId!: string;

  @ApiPropertyOptional({
    description: 'Message content (required unless this is a voice message)',
    maxLength: 2000,
  })
  @ValidateIf((o: SendMessageDto) => o.isVoiceNote !== true)
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  content?: string;

  @ApiPropertyOptional({
    description: 'Voice message: needs voiceKey and voiceDurationSec',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isVoiceNote?: boolean;

  @ApiPropertyOptional({
    description: 'Key from POST /chat/conversations/:id/voice-upload, once uploaded',
    example: 'voice/<senderId>/chat-upload/<uuid>.m4a',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(VOICE_KEY_PATTERN)
  voiceKey?: string;

  @ApiPropertyOptional({ description: 'Voice message length in seconds (1-60)' })
  @IsOptional()
  @IsInt()
  @Min(MIN_VOICE_SECONDS)
  @Max(MAX_VOICE_SECONDS)
  voiceDurationSec?: number;
}

/** Body of POST /chat/conversations/:conversationId/voice-upload. */
export class VoiceUploadDto {
  @ApiProperty({
    description:
      'Sanity check only (1-60). The duration that counts is the voiceDurationSec sent with the message.',
  })
  @IsInt()
  @Min(MIN_VOICE_SECONDS)
  @Max(MAX_VOICE_SECONDS)
  durationSec!: number;
}

/** Response of the voice upload request: PUT the file to uploadUrl, then send voiceKey. */
export class VoiceUploadResponseDto {
  voiceKey!: string;
  uploadUrl!: string;
  expiresIn!: number;
}

/** GET/PATCH /chat/settings. */
export class ChatSettingsDto {
  readReceipts!: boolean;
}

export class UpdateChatSettingsDto {
  @ApiProperty({ description: 'Send and see read receipts' })
  @IsBoolean()
  readReceipts!: boolean;
}

export class MarkReadDto {
  @ApiProperty({ description: 'Message ID to mark as read' })
  @IsUUID()
  messageId!: string;
}

export class TypingIndicatorDto {
  @ApiProperty({ description: 'Conversation ID' })
  @IsUUID()
  conversationId!: string;

  @ApiProperty({ description: 'Is user currently typing?' })
  @IsBoolean()
  isTyping!: boolean;
}

export class JoinConversationDto {
  @ApiProperty({ description: 'Conversation ID to join' })
  @IsUUID()
  conversationId!: string;

  @ApiProperty({
    required: false,
    description:
      'Whether the app is in the foreground. Applied when the join succeeds; omitted leaves the socket state unchanged.',
  })
  @IsOptional()
  @IsBoolean()
  foreground?: boolean;
}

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

/** Fixed, localisable "close kindly" messages: the key goes to the client, the text is the fallback. */
export const CLOSE_MESSAGES = {
  thanks_not_a_match:
    'Thank you for talking with me. I do not think we are a match, and I wish you all the best.',
  not_ready:
    'Thank you for talking with me. I am not ready for this right now, and I wish you all the best.',
  met_someone: 'Thank you for talking with me. I have met someone, and I wish you all the best.',
} as const;
export type CloseMessageKey = keyof typeof CLOSE_MESSAGES;
export const CLOSE_MESSAGE_KEYS = Object.keys(CLOSE_MESSAGES) as CloseMessageKey[];

export class CloseConversationDto {
  @ApiPropertyOptional({
    description: 'Fixed message to leave behind; default thanks_not_a_match',
    enum: CLOSE_MESSAGE_KEYS,
  })
  @IsOptional()
  @IsIn(CLOSE_MESSAGE_KEYS)
  messageKey?: CloseMessageKey;
}

/** Result of closing a conversation, also the payload of the `conversation_closed` socket event. */
export class ConversationClosedDto {
  conversationId!: string;
  closedBy!: string;
  message!: MessageResponseDto;
}

/** Query of GET /chat/conversations/:conversationId/messages. */
export class GetMessagesQueryDto {
  @ApiPropertyOptional({ description: 'Max messages (1-100)', default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @ApiPropertyOptional({
    description: 'Cursor: id of the oldest message already loaded; returns strictly older ones',
  })
  @IsOptional()
  @IsUUID()
  before?: string;

  @ApiPropertyOptional({
    description:
      'Optional createdAt (ISO 8601) of the cursor message. Used with `before` as a (createdAt, id) ' +
      'pair; on its own returns messages created strictly before it.',
  })
  @IsOptional()
  @IsDateString()
  beforeCreatedAt?: string;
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
