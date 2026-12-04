/**
 * Chat DTOs: client events and settings (send, read receipt, typing, join, settings)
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
  Matches,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MIN_VOICE_SECONDS, MAX_VOICE_SECONDS, VOICE_KEY_PATTERN } from './chat-voice.dto';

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
