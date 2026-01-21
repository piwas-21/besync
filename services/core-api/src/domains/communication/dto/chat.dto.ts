/**
 * Chat DTOs
 * 
 * Data transfer objects for real-time chat communication
 * 
 * @module Communication/Chat
 */

import { IsString, IsUUID, IsOptional, IsBoolean, MaxLength, IsNotEmpty } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SendMessageDto {
  @ApiProperty({ description: 'Conversation ID (UUID)' })
  @IsUUID()
  conversationId!: string;

  @ApiProperty({ description: 'Message content', maxLength: 2000 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  content!: string;

  @ApiPropertyOptional({ description: 'Is this a voice note?', default: false })
  @IsOptional()
  @IsBoolean()
  isVoiceNote?: boolean;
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
}

export class MessageResponseDto {
  id!: string;
  conversationId!: string;
  senderId!: string;
  content!: string;
  isVoiceNote!: boolean;
  isRead!: boolean;
  createdAt!: Date;
  expiresAt!: Date;
}

export class ConversationResponseDto {
  id!: string;
  matchId!: string;
  participants!: string[];
  lastMessage?: MessageResponseDto;
  unreadCount!: number;
  createdAt!: Date;
  updatedAt!: Date;
}
