/**
 * Chat DTOs: closing a conversation kindly and paging messages
 *
 * @module Communication/Chat
 */

import { IsUUID, IsOptional, IsInt, Min, Max, IsDateString, IsIn } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import type { MessageResponseDto } from './chat-response.dto';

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
