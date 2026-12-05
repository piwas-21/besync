import type { Message } from '../../../../prisma/generated/prisma/client';
import type { MessageResponseDto } from '../dto';

/** A stored message as the API returns it (also used for the date planner's system messages). */
export function toMessageResponseDto(message: Message): MessageResponseDto {
  return {
    id: message.id,
    conversationId: message.conversationId,
    senderId: message.senderId,
    content: message.content,
    isVoiceNote: message.isVoiceNote,
    isRead: message.isRead,
    createdAt: message.createdAt,
    expiresAt: message.expiresAt,
    systemKey: message.systemKey ?? null,
    systemRef: message.systemRef ?? null,
    systemReason: message.systemReason ?? null,
  };
}
