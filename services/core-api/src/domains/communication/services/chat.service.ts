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
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  attachOpeningItems,
  pickOpeningContext,
} from '../../connection/services/like-opening-context';
import type { Message } from '../../../../prisma/generated/prisma/client';
import { isYourTurn } from './your-turn.service';
import { cancelOpenDatePlans } from '../date-planner/cancel-open-plans';
import { ReadReceiptsService } from './read-receipts.service';
import { VOICE_FALLBACK_TEXT, VoiceMessageService } from './voice-message.service';
import {
  CLOSE_MESSAGES,
  CloseMessageKey,
  ConversationClosedDto,
  SendMessageDto,
  MessageResponseDto,
  MessageReadResultDto,
  VoiceUploadResponseDto,
  ConversationResponseDto,
  ConversationParticipantDto,
} from '../dto';

export const CONVERSATION_UNAVAILABLE = 'CONVERSATION_UNAVAILABLE';
export const NOT_PARTICIPANT = 'NOT_PARTICIPANT';
/** Sending into a conversation that was closed kindly (it stays readable). */
export const CONVERSATION_CLOSED = 'CONVERSATION_CLOSED';

function refusal(message: string, code: string): ForbiddenException {
  return new ForbiddenException({ statusCode: 403, error: 'Forbidden', message, code });
}

/** Conversations returned by default / at most when the client sends no limit. */
export const DEFAULT_CONVERSATION_LIMIT = 100;
/** Peers considered for presence fan-out; a user with more matches gets presence for the most recent ones. */
export const PRESENCE_PEER_LIMIT = 1000;

// Digital Entropy: Messages expire after 24 hours
const MESSAGE_EXPIRY_HOURS = 24;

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
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + MESSAGE_EXPIRY_HOURS);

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
    await this.resetQuietReminderIfOwed(dto.conversationId, senderId, message.id);

    // Update conversation timestamp
    await this.prisma.conversation.update({
      where: { id: dto.conversationId },
      data: { updatedAt: new Date() },
    });

    this.logger.log(`Message sent in conversation ${dto.conversationId}`);

    // A fresh message is unread (nothing to mask); a voice message gets its play URL
    return this.voice.withPlayback(this.toMessageResponse(message), message);
  }

  /**
   * Participant, ACTIVE match (not closed kindly), no block: the checks every send goes through.
   */
  private async assertCanSend(senderId: string, conversationId: string): Promise<void> {
    const conversation = await this.getConversationWithParticipants(conversationId);

    if (!this.isParticipant(conversation, senderId)) {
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
    await this.assertConversationOpen(conversation);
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
    const conversation = await this.getConversationWithParticipants(conversationId);

    if (!this.isParticipant(conversation, userId)) {
      throw refusal('You are not a participant in this conversation', NOT_PARTICIPANT);
    }

    await this.assertConversationOpen(conversation, { allowClosed: true });

    const cursor = await this.resolveCursor(conversationId, before, beforeCreatedAt);

    const messages = await this.prisma.message.findMany({
      where: {
        conversationId,
        fadedAt: null, // Only non-faded messages
        ...(cursor && { OR: this.olderThan(cursor) }),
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
   * Keyset cursor for message pagination: (createdAt, id) of the last message
   * the client has. `before` (a message id) is resolved to that message's
   * createdAt; `beforeCreatedAt` alone gives a time-only cursor.
   */
  private async resolveCursor(
    conversationId: string,
    before?: string,
    beforeCreatedAt?: string
  ): Promise<{ createdAt: Date; id?: string } | null> {
    if (before) {
      // Scoped to the conversation so a cursor cannot probe other chats.
      const anchor = await this.prisma.message.findFirst({
        where: { id: before, conversationId },
        select: { id: true, createdAt: true },
      });
      if (!anchor) {
        throw new BadRequestException('Unknown pagination cursor');
      }
      return { createdAt: anchor.createdAt, id: anchor.id };
    }
    if (beforeCreatedAt) {
      const createdAt = new Date(beforeCreatedAt);
      if (Number.isNaN(createdAt.getTime())) {
        throw new BadRequestException('Invalid beforeCreatedAt');
      }
      return { createdAt };
    }
    return null;
  }

  /** Prisma filter for rows strictly older than the cursor in (createdAt, id) order. */
  private olderThan(cursor: { createdAt: Date; id?: string }) {
    if (!cursor.id) {
      return [{ createdAt: { lt: cursor.createdAt } }];
    }
    return [
      { createdAt: { lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, id: { lt: cursor.id } },
    ];
  }

  /**
   * Mark a message as read.
   *
   * Returns the receipt to broadcast, or null when nothing changed (the
   * sender cannot mark their own message, or read receipts are off for either person).
   */
  async markAsRead(userId: string, messageId: string): Promise<MessageReadResultDto | null> {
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
    await this.assertConversationOpen(message.conversation, { allowClosed: true });

    // Only mark as read if not the sender
    if (message.senderId === userId) {
      return null;
    }

    // Compare-and-set: only the call that actually flips unread -> read reports
    // a change, so repeated or concurrent reads never re-notify the sender.
    const { count } = await this.prisma.message.updateMany({
      where: { id: messageId, isRead: false },
      data: { isRead: true },
    });
    if (count === 0) {
      return null;
    }

    // The row is flipped (the reader's own state), but when either side has read receipts off the
    // sender must learn nothing: no receipt to broadcast (T-121 D4).
    if (!(await this.receipts.bothOn(userId, message.senderId))) {
      return null;
    }

    return {
      conversationId: message.conversationId,
      messageId,
      readerId: userId,
      senderId: message.senderId,
    };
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
    const activeUser = { accountStatus: 'ACTIVE' as const, deletedAt: null };
    const participantSelect = {
      id: true,
      profile: {
        select: {
          displayName: true,
          photos: {
            // Primary photo first; falls back to the lead photo if none is flagged.
            orderBy: [{ isPrimary: 'desc' as const }, { order: 'asc' as const }],
            take: 1,
            select: { url: true },
          },
        },
      },
    };

    const fetchMatches = (status: 'ACTIVE' | 'UNMATCHED', take: number) =>
      this.prisma.match.findMany({
        where: {
          OR: [{ user1Id: userId }, { user2Id: userId }],
          status,
          user1: activeUser,
          user2: activeUser,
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
          user1: { select: participantSelect },
          user2: { select: participantSelect },
        },
        orderBy: {
          conversation: { updatedAt: 'desc' },
        },
        take,
      });

    // ACTIVE chats first (up to the limit), closed-kindly (UNMATCHED) ones fill what is left:
    // newer closed chats can never push an active conversation out of the list.
    const listMatches = async () => {
      const active = await fetchMatches('ACTIVE', limit);
      if (active.length >= limit) return active;
      const seen = new Set(active.map((m) => m.id));
      const closed = await fetchMatches('UNMATCHED', limit - active.length);
      return [...active, ...closed.filter((m) => !seen.has(m.id))];
    };

    const [matches, blockedIds] = await Promise.all([
      listMatches(),
      this.getBlockedPeerIds(userId),
    ]);

    if (matches.length >= limit) {
      // The list was cut at the limit; no paging yet (decision 2026-11-28). No user id in the log.
      this.logger.warn(
        `getUserConversations hit its limit (${limit}); the conversation list may be truncated`
      );
    }

    const visible = matches
      .filter((m) => m.conversation)
      .filter((m) => !blockedIds.has(m.user1Id === userId ? m.user2Id : m.user1Id));

    // T-070: the note of the like that led to the match is the conversation's opening context.
    // Only the public `note` column is selected; the private note is never read here.
    const noteLikes =
      visible.length === 0
        ? []
        : await this.prisma.like.findMany({
            where: {
              AND: [
                // A note, or a like that pointed at one photo or prompt (T-218).
                { OR: [{ note: { not: null } }, { targetType: { not: null } }] },
                {
                  OR: visible.flatMap((m) => [
                    { fromUserId: m.user1Id, toUserId: m.user2Id },
                    { fromUserId: m.user2Id, toUserId: m.user1Id },
                  ]),
                },
              ],
            },
            select: {
              fromUserId: true,
              toUserId: true,
              note: true,
              targetType: true,
              targetId: true,
              createdAt: true,
            },
          });

    const peerOf = (m: { user1Id: string; user2Id: string }) =>
      m.user1Id === userId ? m.user2Id : m.user1Id;
    const receiptsOff = await this.receipts.usersWithReceiptsOff([userId, ...visible.map(peerOf)]);
    const lastMessages = new Map(
      await Promise.all(
        visible.flatMap((m) => {
          const last = m.conversation!.messages[0];
          if (!last) return [];
          const receiptsOn = !receiptsOff.has(userId) && !receiptsOff.has(peerOf(m));
          return [
            this.toViewerResponse(last, userId, receiptsOn).then(
              (response) => [last.id, response] as const
            ),
          ];
        })
      )
    );

    // T-225: an accepted Sync Signal is what made the match, so it wins over likes.
    const acceptedSignals =
      visible.length === 0
        ? []
        : await this.prisma.syncSignal.findMany({
            where: {
              responded: true,
              OR: visible.flatMap((m) => [
                { fromUserId: m.user1Id, toUserId: m.user2Id },
                { fromUserId: m.user2Id, toUserId: m.user1Id },
              ]),
            },
            select: {
              fromUserId: true,
              toUserId: true,
              message: true,
              targetType: true,
              targetId: true,
              createdAt: true,
            },
          });

    const baseContexts = visible.map((match) => {
      const samePair = (a: string, b: string) =>
        (a === match.user1Id && b === match.user2Id) ||
        (a === match.user2Id && b === match.user1Id);
      const signalContext = pickOpeningContext(
        acceptedSignals
          .filter((s) => samePair(s.fromUserId, s.toUserId))
          .map((s) => ({
            fromUserId: s.fromUserId,
            note: s.message,
            targetType: s.targetType,
            targetId: s.targetId,
            createdAt: s.createdAt,
          }))
      );
      if (signalContext) return { ...signalContext, source: 'signal' as const };
      return pickOpeningContext(noteLikes.filter((l) => samePair(l.fromUserId, l.toUserId)));
    });
    // The liked photo or prompt belongs to the person who received that like.
    const openingContexts = await attachOpeningItems(
      this.prisma,
      baseContexts.map((context, i) => {
        const m = visible[i]!;
        return { context, ownerUserId: context?.fromUserId === m.user1Id ? m.user2Id : m.user1Id };
      })
    );

    const items = visible.map((match, index) => {
      const conv = match.conversation!;
      const lastMessage = conv.messages[0];
      const closed = match.status === 'UNMATCHED';
      const openingContext = openingContexts[index];

      return {
        id: conv.id,
        matchId: match.id,
        participants: [this.toParticipant(match.user1), this.toParticipant(match.user2)].sort(
          (a, b) => Number(b.id === userId) - Number(a.id === userId)
        ),
        lastMessage: lastMessage ? lastMessages.get(lastMessage.id) : undefined,
        unreadCount: 0, // Would calculate in real implementation
        createdAt: conv.createdAt,
        updatedAt: conv.updatedAt,
        closed,
        closedAt: closed ? (lastMessage?.createdAt ?? conv.updatedAt) : null,
        // A closed chat never waits on anybody
        yourTurn: !closed && isYourTurn(lastMessage?.senderId, userId),
        lastMessageAt: lastMessage?.createdAt ?? null,
        ...(openingContext ? { openingContext } : {}),
      };
    });

    // Closed chats below the active ones; the updatedAt order is kept inside each group
    return [...items.filter((c) => !c.closed), ...items.filter((c) => c.closed)];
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
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { match: { select: { id: true, user1Id: true, user2Id: true, status: true } } },
    });
    const match = conversation?.match;
    if (!match || (match.user1Id !== userId && match.user2Id !== userId)) {
      throw new NotFoundException('Conversation not found');
    }

    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + MESSAGE_EXPIRY_HOURS);

    // Compare-and-set on ACTIVE: of two parallel closes only one writes the message.
    const message = await this.prisma.$transaction(async (tx) => {
      // Same lock order as the date planner: conversation row first, then match and plans
      await tx.$queryRaw`SELECT "id" FROM "conversations" WHERE "id" = ${conversationId}::uuid FOR UPDATE`;
      const { count } = await tx.match.updateMany({
        where: { id: match.id, status: 'ACTIVE' },
        data: { status: 'UNMATCHED' },
      });
      if (count === 0) return null;
      // T-071: a closed chat keeps no date plan: cancelled silently, check-ins and evenings gone
      await cancelOpenDatePlans(tx, { conversationId });
      return tx.message.create({
        data: {
          conversationId,
          senderId: userId,
          content: CLOSE_MESSAGES[messageKey],
          systemKey: messageKey,
          expiresAt,
        },
      });
    });
    if (!message) {
      throw new NotFoundException('Conversation not found');
    }

    this.logger.log(`Conversation ${conversationId} closed kindly`);
    return {
      conversationId,
      closedBy: userId,
      message: this.toMessageResponse(message),
      recipientId: match.user1Id === userId ? match.user2Id : match.user1Id,
    };
  }

  /**
   * Users who may be shown this user's presence: the other side of every
   * ACTIVE match whose account is ACTIVE, with no block in either direction.
   */
  async getPresencePeerIds(userId: string): Promise<string[]> {
    const activeUser = { accountStatus: 'ACTIVE' as const, deletedAt: null };
    const [matches, blockedIds] = await Promise.all([
      this.prisma.match.findMany({
        where: {
          OR: [
            { user1Id: userId, user2: activeUser },
            { user2Id: userId, user1: activeUser },
          ],
          status: 'ACTIVE',
        },
        select: { user1Id: true, user2Id: true },
        orderBy: [{ matchedAt: 'desc' }, { id: 'desc' }],
        take: PRESENCE_PEER_LIMIT,
      }),
      this.getBlockedPeerIds(userId),
    ]);

    return matches
      .map((m) => (m.user1Id === userId ? m.user2Id : m.user1Id))
      .filter((peerId) => !blockedIds.has(peerId));
  }

  /** Ids of users the given user has blocked or been blocked by. */
  private async getBlockedPeerIds(userId: string): Promise<Set<string>> {
    const blocks = await this.prisma.block.findMany({
      where: { OR: [{ blockerUserId: userId }, { blockedUserId: userId }] },
      select: { blockerUserId: true, blockedUserId: true },
    });
    return new Set(
      blocks.map((b) => (b.blockerUserId === userId ? b.blockedUserId : b.blockerUserId))
    );
  }

  private toParticipant(user: {
    id: string;
    profile?: { displayName?: string | null; photos?: { url: string }[] } | null;
  }): ConversationParticipantDto {
    return {
      id: user.id,
      name: user.profile?.displayName ?? null,
      photoUrl: user.profile?.photos?.[0]?.url ?? null,
    };
  }

  /**
   * Create (or return) the conversation for a match.
   *
   * The caller must be one of the two users, the match must be ACTIVE and the
   * pair must not be blocked / suspended (403 otherwise).
   */
  async createConversation(userId: string, matchId: string): Promise<string> {
    const match = await this.prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true, user1Id: true, user2Id: true, status: true },
    });
    if (!match) {
      throw new NotFoundException('Match not found');
    }
    if (!this.isParticipant({ match }, userId)) {
      throw refusal('You are not a participant in this match', NOT_PARTICIPANT);
    }
    await this.assertConversationOpen({ match });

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
  private async assertConversationOpen(
    conversation: {
      match: { user1Id: string; user2Id: string; status: string };
    },
    options: { allowClosed?: boolean } = {}
  ): Promise<void> {
    const { user1Id, user2Id, status } = conversation.match;
    const closedOk = options.allowClosed === true && status === 'UNMATCHED';
    if (status !== 'ACTIVE' && !closedOk) {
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
    const bothActive = users.length === 2 && users.every((u) => u.accountStatus === 'ACTIVE');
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
    await this.assertConversationOpen(conversation, { allowClosed: true });
  }

  /**
   * Called after the new message is stored. A reminded user who writes back ends the wait: clear the marker so a later wait can be
   * reminded again. Only when the sender was the one who owed the reply (the latest message is
   * from the other person); the waiting person adding messages does not reset it. Best effort.
   */
  private async resetQuietReminderIfOwed(
    conversationId: string,
    senderId: string,
    newMessageId: string
  ): Promise<void> {
    try {
      const last = await this.prisma.message.findFirst({
        where: { conversationId, id: { not: newMessageId } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { senderId: true },
      });
      if (last && last.senderId !== senderId) {
        await this.prisma.conversation.updateMany({
          where: { id: conversationId, quietReminderSentAt: { not: null } },
          data: { quietReminderSentAt: null },
        });
      }
    } catch (error) {
      this.logger.warn(`Quiet reminder reset failed: ${(error as Error)?.name ?? 'error'}`);
    }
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
    userId: string
  ): boolean {
    return conversation.match.user1Id === userId || conversation.match.user2Id === userId;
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

  /**
   * Convert message to response DTO
   */
  private toMessageResponse(message: Message): MessageResponseDto {
    return toMessageResponseDto(message);
  }
}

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
