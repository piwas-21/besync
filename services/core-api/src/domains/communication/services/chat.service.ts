/**
 * Chat Service
 * 
 * Handles message persistence, conversation management, and Digital Entropy
 * 
 * @module Communication/Chat
 */

import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { SendMessageDto, MessageResponseDto, ConversationResponseDto } from '../dto';

export const CONVERSATION_UNAVAILABLE = 'CONVERSATION_UNAVAILABLE';
export const NOT_PARTICIPANT = 'NOT_PARTICIPANT';

function refusal(message: string, code: string): ForbiddenException {
  return new ForbiddenException({ statusCode: 403, error: 'Forbidden', message, code });
}

// Digital Entropy: Messages expire after 24 hours
const MESSAGE_EXPIRY_HOURS = 24;

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Send a message in a conversation
   */
  async sendMessage(
    senderId: string,
    dto: SendMessageDto,
  ): Promise<MessageResponseDto> {
    // Verify sender is part of the conversation
    const conversation = await this.getConversationWithParticipants(dto.conversationId);
    
    if (!this.isParticipant(conversation, senderId)) {
      throw refusal('You are not a participant in this conversation', NOT_PARTICIPANT);
    }

    await this.assertConversationOpen(conversation);

    // Calculate expiry time (Digital Entropy - 24 hours)
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + MESSAGE_EXPIRY_HOURS);

    const message = await this.prisma.message.create({
      data: {
        conversationId: dto.conversationId,
        senderId,
        content: dto.content,
        isVoiceNote: dto.isVoiceNote ?? false,
        expiresAt,
      },
    });

    // Update conversation timestamp
    await this.prisma.conversation.update({
      where: { id: dto.conversationId },
      data: { updatedAt: new Date() },
    });

    this.logger.log(`Message sent in conversation ${dto.conversationId}`);

    return this.toMessageResponse(message);
  }

  /**
   * Get messages for a conversation
   */
  async getMessages(
    userId: string,
    conversationId: string,
    limit: number = 50,
    before?: string,
  ): Promise<MessageResponseDto[]> {
    // Verify user is participant
    const conversation = await this.getConversationWithParticipants(conversationId);
    
    if (!this.isParticipant(conversation, userId)) {
      throw refusal('You are not a participant in this conversation', NOT_PARTICIPANT);
    }

    await this.assertConversationOpen(conversation);

    const messages = await this.prisma.message.findMany({
      where: {
        conversationId,
        fadedAt: null, // Only non-faded messages
        ...(before && { id: { lt: before } }),
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return messages.map(this.toMessageResponse);
  }

  /**
   * Mark a message as read
   */
  async markAsRead(userId: string, messageId: string): Promise<void> {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      include: {
        conversation: {
          include: { match: true },
        },
      },
    });

    if (!message) {
      throw new NotFoundException('Message not found');
    }

    // Verify user is participant (and not the sender)
    const match = message.conversation.match;
    if (match.user1Id !== userId && match.user2Id !== userId) {
      throw refusal('You are not a participant in this conversation', NOT_PARTICIPANT);
    }
    await this.assertConversationOpen(message.conversation);

    // Only mark as read if not the sender
    if (message.senderId !== userId) {
      await this.prisma.message.update({
        where: { id: messageId },
        data: { isRead: true },
      });
    }
  }

  /**
   * Get user's conversations
   */
  async getUserConversations(userId: string): Promise<ConversationResponseDto[]> {
    const matches = await this.prisma.match.findMany({
      where: {
        OR: [{ user1Id: userId }, { user2Id: userId }],
        status: 'ACTIVE',
      },
      include: {
        conversation: {
          include: {
            messages: {
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
        user1: { select: { id: true } },
        user2: { select: { id: true } },
      },
      orderBy: {
        conversation: { updatedAt: 'desc' },
      },
    });

    return matches
      .filter(m => m.conversation)
      .map(match => {
        const conv = match.conversation!;
        const lastMessage = conv.messages[0];
        const otherUserId = match.user1Id === userId ? match.user2Id : match.user1Id;

        return {
          id: conv.id,
          matchId: match.id,
          participants: [userId, otherUserId],
          lastMessage: lastMessage ? this.toMessageResponse(lastMessage) : undefined,
          unreadCount: 0, // Would calculate in real implementation
          createdAt: conv.createdAt,
          updatedAt: conv.updatedAt,
        };
      });
  }

  /**
   * Create conversation for a match
   */
  async createConversation(matchId: string): Promise<string> {
    const existing = await this.prisma.conversation.findUnique({
      where: { matchId },
    });

    if (existing) {
      return existing.id;
    }

    const conversation = await this.prisma.conversation.create({
      data: { matchId },
    });

    this.logger.log(`Conversation created for match ${matchId}`);
    return conversation.id;
  }

  /**
   * Get conversation with match info for participant validation
   */
  private async getConversationWithParticipants(conversationId: string) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { match: true },
    });

    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }

    return conversation;
  }

  /**
   * Safety enforcement: the match must be ACTIVE and neither participant
   * may have blocked the other.
   */
  private async assertConversationOpen(conversation: {
    match: { user1Id: string; user2Id: string; status: string };
  }): Promise<void> {
    const { user1Id, user2Id, status } = conversation.match;
    if (status !== 'ACTIVE') {
      throw refusal('This conversation is no longer available', CONVERSATION_UNAVAILABLE);
    }

    const [block, users] = await Promise.all([
      this.prisma.block.findFirst({
        where: {
          OR: [
            { blockerUserId: user1Id, blockedUserId: user2Id },
            { blockerUserId: user2Id, blockedUserId: user1Id },
          ],
        },
        select: { id: true },
      }),
      this.prisma.user.findMany({
        where: { id: { in: [user1Id, user2Id] } },
        select: { id: true, accountStatus: true },
      }),
    ]);
    const bothActive =
      users.length === 2 && users.every((u) => u.accountStatus === 'ACTIVE');
    if (block || !bothActive) {
      throw refusal('This conversation is no longer available', CONVERSATION_UNAVAILABLE);
    }
  }

  /**
   * Verify the user may use the conversation right now (participant,
   * ACTIVE match, no block, both accounts ACTIVE). Throws ForbiddenException.
   */
  async assertCanAccess(userId: string, conversationId: string): Promise<void> {
    const conversation = await this.getConversationWithParticipants(conversationId);
    if (!this.isParticipant(conversation, userId)) {
      throw refusal('You are not a participant in this conversation', NOT_PARTICIPANT);
    }
    await this.assertConversationOpen(conversation);
  }

  /** Conversation id for a pair of users, if any. */
  async getConversationIdBetween(userA: string, userB: string): Promise<string | null> {
    const conversation = await this.prisma.conversation.findFirst({
      where: {
        match: {
          OR: [
            { user1Id: userA, user2Id: userB },
            { user1Id: userB, user2Id: userA },
          ],
        },
      },
      select: { id: true },
    });
    return conversation?.id ?? null;
  }

  /** True when the user exists and their account is ACTIVE. */
  async isAccountActive(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { accountStatus: true },
    });
    return user?.accountStatus === 'ACTIVE';
  }

  /**
   * Check if user is a participant in conversation
   */
  private isParticipant(
    conversation: { match: { user1Id: string; user2Id: string } },
    userId: string,
  ): boolean {
    return (
      conversation.match.user1Id === userId ||
      conversation.match.user2Id === userId
    );
  }

  /**
   * Convert message to response DTO
   */
  private toMessageResponse(message: any): MessageResponseDto {
    return {
      id: message.id,
      conversationId: message.conversationId,
      senderId: message.senderId,
      content: message.content,
      isVoiceNote: message.isVoiceNote,
      isRead: message.isRead,
      createdAt: message.createdAt,
      expiresAt: message.expiresAt,
    };
  }
}
