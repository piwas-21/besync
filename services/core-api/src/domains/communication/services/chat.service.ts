/**
 * Chat Service
 *
 * Handles message persistence, conversation management, and Digital Entropy
 *
 * @module Communication/Chat
 */

import { Injectable, BadRequestException, ConflictException, Logger } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import type { Message } from '../../../../prisma/generated/prisma/client';
import { ReadReceiptsService } from './read-receipts.service';
import { VOICE_FALLBACK_TEXT, VoiceMessageService } from './voice-message.service';
import { toMessageResponseDto } from './message-response';
import {
  CONVERSATION_CLOSED,
  DEFAULT_CONVERSATION_LIMIT,
  NOT_PARTICIPANT,
  isParticipant,
  messageExpiresAt,
  refusal,
} from './chat.shared';
import { assertConversationOpen, getConversationWithParticipants } from './chat.access';
import { markMessageRead, olderThan, resolveCursor } from './chat.messages.queries';
import { closeConversationTx } from './chat.close';
import { findPresencePeerIds, resetQuietReminderIfOwed } from './chat.presence';
import { listUserConversations } from './chat.conversation-list';
import {
  createConversationForMatch,
  findConversationIdBetween,
  isUserAccountActive,
} from './chat.lookup';
import {
  CloseMessageKey,
  ConversationClosedDto,
  SendMessageDto,
  MessageResponseDto,
  MessageReadResultDto,
  VoiceUploadResponseDto,
  ConversationResponseDto,
} from '../dto';

export { toMessageResponseDto } from './message-response';
export {
  CONVERSATION_UNAVAILABLE,
  NOT_PARTICIPANT,
  CONVERSATION_CLOSED,
  DEFAULT_CONVERSATION_LIMIT,
  PRESENCE_PEER_LIMIT,
} from './chat.shared';

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly voice: VoiceMessageService,
    private readonly receipts: ReadReceiptsService
  ) {}

  /**
   * Send a message in a conversation
   */
  async sendMessage(senderId: string, dto: SendMessageDto): Promise<MessageResponseDto> {
    await this.assertCanSend(senderId, dto.conversationId);

    // Text needs content; a voice message is claimed, checked and copied before anything is stored
    if (dto.isVoiceNote !== true && !dto.content) {
      throw new BadRequestException('Message content is required');
    }
    const voice = await this.voice.acquire(senderId, dto);
    const content = voice ? VOICE_FALLBACK_TEXT : (dto.content as string);

    // Calculate expiry time (Digital Entropy - 24 hours)
    const expiresAt = messageExpiresAt();

    let message: Message;
    try {
      message = await this.prisma.message.create({
        data: {
          conversationId: dto.conversationId,
          senderId,
          content,
          isVoiceNote: voice !== null,
          ...(voice ? { voiceKey: voice.voiceKey, voiceDurationSec: voice.voiceDurationSec } : {}),
          expiresAt,
        },
      });
    } catch (error) {
      if (voice) await this.voice.abort(voice);
      throw error;
    }
    // The upload is client-writable: it goes away now that the message holds the copy
    if (voice) await this.voice.complete(voice);

    // The wait is over only once the reply is stored (a failed insert keeps the marker)
    await resetQuietReminderIfOwed(
      this.prisma,
      this.logger,
      dto.conversationId,
      senderId,
      message.id
    );

    // Update conversation timestamp
    await this.prisma.conversation.update({
      where: { id: dto.conversationId },
      data: { updatedAt: new Date() },
    });

    this.logger.log(`Message sent in conversation ${dto.conversationId}`);

    // A fresh message is unread (nothing to mask); a voice message gets its play URL
    return this.voice.withPlayback(toMessageResponseDto(message), message);
  }

  /**
   * Participant, ACTIVE match (not closed kindly), no block: the checks every send goes through.
   */
  private async assertCanSend(senderId: string, conversationId: string): Promise<void> {
    const conversation = await getConversationWithParticipants(this.prisma, conversationId);

    if (!isParticipant(conversation, senderId)) {
      throw refusal('You are not a participant in this conversation', NOT_PARTICIPANT);
    }

    if (conversation.match.status === 'UNMATCHED') {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message: 'This conversation was closed',
        code: CONVERSATION_CLOSED,
      });
    }
    await assertConversationOpen(this.prisma, conversation);
  }

  /** T-121: presigned upload for a chat voice message (same checks as sending). */
  async createVoiceUpload(userId: string, conversationId: string): Promise<VoiceUploadResponseDto> {
    await this.assertCanSend(userId, conversationId);
    return this.voice.createUpload(userId);
  }

  /**
   * Get messages for a conversation
   */
  async getMessages(
    userId: string,
    conversationId: string,
    limit: number = 50,
    before?: string,
    beforeCreatedAt?: string
  ): Promise<MessageResponseDto[]> {
    // Verify user is participant
    const conversation = await getConversationWithParticipants(this.prisma, conversationId);

    if (!isParticipant(conversation, userId)) {
      throw refusal('You are not a participant in this conversation', NOT_PARTICIPANT);
    }

    await assertConversationOpen(this.prisma, conversation, { allowClosed: true });

    const cursor = await resolveCursor(this.prisma, conversationId, before, beforeCreatedAt);

    const messages = await this.prisma.message.findMany({
      where: {
        conversationId,
        fadedAt: null, // Only non-faded messages
        ...(cursor && { OR: olderThan(cursor) }),
      },
      // Newest first; id breaks ties between messages created in the same instant.
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });

    const { user1Id, user2Id } = conversation.match;
    const peerId = user1Id === userId ? user2Id : user1Id;
    // Only the sender's own read messages can leak a receipt; skip the lookup otherwise
    const receiptsOn = messages.some((m) => m.senderId === userId && m.isRead)
      ? await this.receipts.bothOn(userId, peerId)
      : true;
    return Promise.all(messages.map((m) => this.toViewerResponse(m, userId, receiptsOn)));
  }

  /**
   * Mark a message as read.
   *
   * Returns the receipt to broadcast, or null when nothing changed (the
   * sender cannot mark their own message, or read receipts are off for either person).
   */
  async markAsRead(userId: string, messageId: string): Promise<MessageReadResultDto | null> {
    return markMessageRead(this.prisma, this.receipts, userId, messageId);
  }

  /**
   * Get user's conversations.
   *
   * Only ACTIVE matches where both accounts are ACTIVE and neither user has
   * blocked the other. `participants` holds both users as
   * `{ id, name, photoUrl }` (name = display name, photoUrl = primary photo);
   * email addresses are never exposed.
   */
  async getUserConversations(
    userId: string,
    limit: number = DEFAULT_CONVERSATION_LIMIT
  ): Promise<ConversationResponseDto[]> {
    return listUserConversations(
      {
        prisma: this.prisma,
        receipts: this.receipts,
        logger: this.logger,
        toViewerResponse: (message, viewerId, receiptsOn) =>
          this.toViewerResponse(message, viewerId, receiptsOn),
      },
      userId,
      limit
    );
  }

  /**
   * Close a conversation kindly (T-073): one final fixed message from the user, then the match is
   * UNMATCHED for both (no block, no report). Not a participant, unknown id and an already closed
   * (or blocked) conversation all answer 404, so nothing leaks. Never throws 403.
   */
  async closeConversation(
    userId: string,
    conversationId: string,
    messageKey: CloseMessageKey = 'thanks_not_a_match'
  ): Promise<ConversationClosedDto & { recipientId: string }> {
    const { match, message } = await closeConversationTx(
      this.prisma,
      userId,
      conversationId,
      messageKey
    );

    this.logger.log(`Conversation ${conversationId} closed kindly`);
    return {
      conversationId,
      closedBy: userId,
      message: toMessageResponseDto(message),
      recipientId: match.user1Id === userId ? match.user2Id : match.user1Id,
    };
  }

  /**
   * Users who may be shown this user's presence: the other side of every
   * ACTIVE match whose account is ACTIVE, with no block in either direction.
   */
  async getPresencePeerIds(userId: string): Promise<string[]> {
    return findPresencePeerIds(this.prisma, userId);
  }

  /**
   * Create (or return) the conversation for a match.
   *
   * The caller must be one of the two users, the match must be ACTIVE and the
   * pair must not be blocked / suspended (403 otherwise).
   */
  async createConversation(userId: string, matchId: string): Promise<string> {
    return createConversationForMatch(this.prisma, this.logger, userId, matchId);
  }

  /**
   * Verify the user may use the conversation right now (participant,
   * ACTIVE match, no block, both accounts ACTIVE). Throws ForbiddenException.
   */
  async assertCanAccess(userId: string, conversationId: string): Promise<void> {
    const conversation = await getConversationWithParticipants(this.prisma, conversationId);
    if (!isParticipant(conversation, userId)) {
      throw refusal('You are not a participant in this conversation', NOT_PARTICIPANT);
    }
    await assertConversationOpen(this.prisma, conversation, { allowClosed: true });
  }

  /** Conversation id for a pair of users, if any. */
  async getConversationIdBetween(userA: string, userB: string): Promise<string | null> {
    return findConversationIdBetween(this.prisma, userA, userB);
  }

  /** True when the user exists and their account is ACTIVE. */
  async isAccountActive(userId: string): Promise<boolean> {
    return isUserAccountActive(this.prisma, userId);
  }

  /**
   * Response as `viewerId` sees it: the sender's `isRead` is reported false unless both people
   * have read receipts on (T-121 D4), and a voice message carries its presigned play URL.
   */
  private toViewerResponse(
    message: Message,
    viewerId: string,
    receiptsOn: boolean
  ): Promise<MessageResponseDto> {
    const base = toMessageResponseDto(message);
    const masked = message.senderId === viewerId && !receiptsOn ? { ...base, isRead: false } : base;
    return this.voice.withPlayback(masked, message);
  }
}
