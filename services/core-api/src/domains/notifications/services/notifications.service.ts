/**
 * Notifications Service (Expo push)
 *
 * Sends the two MVP push types (NEW_MATCH, NEW_MESSAGE). Every entry point is
 * fire-and-forget safe: it never throws, so a push failure can never break the
 * request that triggered it.
 *
 * Rules enforced in send():
 * - recipient must be ACTIVE and not deleted
 * - never between a blocked pair (either direction)
 * - respects the per-type preference
 * - batches through expo-server-sdk chunks; DeviceNotRegistered (ticket or
 *   receipt) deletes the token
 *
 * @module Notifications
 */

import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { ExpoPushMessage } from 'expo-server-sdk';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { DelayedQueueService } from '../../../common/redis/delayed-queue.service';
import {
  DatePlanNotificationData,
  NotificationData,
  NotificationType,
  PREFERENCE_KEY,
  buildPushContent,
  firstName,
} from '../notification-content';
import {
  EXPO_PUSH_CLIENT,
  EXPO_TOKEN_SHAPE,
  MAX_DEVICES_PER_PUSH,
  RECEIPT_POLL_INTERVAL_MS,
  type ConversationClosedPushEvent,
  type DatePlanPushEvent,
  type ExpoPushClient,
  type NewMessageEvent,
} from './notification-push.types';
import { MATCH_SELECT, otherParticipant } from './conversation-recipient';
import { NotificationSettingsService } from './notification-settings.service';
import { PushReceiptProcessor } from './push-receipt-processor';
import { buildPushMessages, describeError, readTickets } from './push-receipts';
import { inSequence } from '../../../common/async/in-sequence';

// Everything that used to be defined here keeps its export name.
export {
  EXPO_PUSH_CLIENT,
  MAX_DEVICES_PER_PUSH,
  RECEIPT_CHECK_DELAY_MS,
  RECEIPT_CLAIM_LEASE_MS,
  RECEIPT_MAX_AGE_MS,
  RECEIPT_POLL_INTERVAL_MS,
} from './notification-push.types';
export type {
  ConversationClosedPushEvent,
  DatePlanPushEvent,
  ExpoPushClient,
  NewMessageEvent,
} from './notification-push.types';

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private receiptPoller?: NodeJS.Timeout;
  private readonly receipts: PushReceiptProcessor;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: NotificationSettingsService,
    @Inject(EXPO_PUSH_CLIENT) private readonly expo: ExpoPushClient,
    /** Pending receipt checks live here (Redis; in-process fallback without it). */
    private readonly queue: DelayedQueueService
  ) {
    this.receipts = new PushReceiptProcessor({
      prisma,
      expo,
      queue,
      logger: this.logger,
      removeTokens: (tokens) => this.removeTokens(tokens),
    });
  }

  onModuleInit(): void {
    // Every instance polls; the queue hands each due entry to exactly one of them.
    this.receiptPoller = setInterval(
      () => void this.processDueReceipts(),
      RECEIPT_POLL_INTERVAL_MS
    );
    this.receiptPoller.unref();
  }

  onModuleDestroy(): void {
    if (this.receiptPoller) clearInterval(this.receiptPoller);
    this.receiptPoller = undefined;
  }

  // --- Triggers ---------------------------------------------------------

  /** Both users of a brand-new ACTIVE match. Never throws. */
  async notifyNewMatch(userAId: string, userBId: string, matchId: string): Promise<void> {
    await Promise.all([
      this.send(userAId, NotificationType.NEW_MATCH, { otherUserId: userBId, matchId }),
      this.send(userBId, NotificationType.NEW_MATCH, { otherUserId: userAId, matchId }),
    ]);
  }

  /** The recipient of a new message, unless they are in the conversation room. Never throws. */
  async notifyNewMessage(event: NewMessageEvent): Promise<void> {
    try {
      const conversation = await this.prisma.conversation.findUnique({
        where: { id: event.conversationId },
        select: MATCH_SELECT,
      });
      if (conversation?.match.status !== 'ACTIVE') return;

      const recipientId = otherParticipant(conversation.match, event.senderId);
      if (!recipientId || event.presentUserIds.includes(recipientId)) return;

      await this.send(recipientId, NotificationType.NEW_MESSAGE, {
        otherUserId: event.senderId,
        conversationId: event.conversationId,
      });
    } catch (error) {
      this.logger.warn(`New-message notification failed: ${this.describe(error)}`);
    }
  }

  /**
   * The other participant of the person who changed a date plan, unless they are watching the
   * conversation. Silent cancellations (block, close) never come through here. Never throws.
   */
  async notifyDatePlan(event: DatePlanPushEvent): Promise<void> {
    try {
      const conversation = await this.prisma.conversation.findUnique({
        where: { id: event.conversationId },
        select: MATCH_SELECT,
      });
      if (conversation?.match.status !== 'ACTIVE') return;

      const recipientId = otherParticipant(conversation.match, event.actorId);
      if (!recipientId || event.presentUserIds.includes(recipientId)) return;

      const data: DatePlanNotificationData = {
        otherUserId: event.actorId,
        conversationId: event.conversationId,
        planId: event.planId,
        kind: event.kind,
      };
      await this.send(recipientId, NotificationType.DATE_PLAN, data);
    } catch (error) {
      this.logger.warn(`Date-plan notification failed: ${this.describe(error)}`);
    }
  }

  /**
   * The other participant of the person who closed the conversation kindly, unless they are
   * watching it (the socket event already reached them). Only after the close happened
   * (match UNMATCHED). Never throws.
   */
  async notifyConversationClosed(event: ConversationClosedPushEvent): Promise<void> {
    try {
      const conversation = await this.prisma.conversation.findUnique({
        where: { id: event.conversationId },
        select: MATCH_SELECT,
      });
      if (conversation?.match.status !== 'UNMATCHED') return;

      const recipientId = otherParticipant(conversation.match, event.closedBy);
      if (!recipientId || event.presentUserIds.includes(recipientId)) return;

      // otherUserId only feeds the block check; the content builder leaves it out of the push
      await this.send(recipientId, NotificationType.CONVERSATION_CLOSED, {
        otherUserId: event.closedBy,
        conversationId: event.conversationId,
      });
    } catch (error) {
      this.logger.warn(`Conversation-closed notification failed: ${this.describe(error)}`);
    }
  }

  // --- Sending ----------------------------------------------------------

  /** Send one notification to all of a user's devices. Never throws. */
  async send(userId: string, type: NotificationType, data: NotificationData): Promise<void> {
    try {
      await this.deliver(userId, type, data);
    } catch (error) {
      this.logger.warn(`Push ${type} to ${userId} failed: ${this.describe(error)}`);
    }
  }

  private async deliver(
    userId: string,
    type: NotificationType,
    data: NotificationData
  ): Promise<void> {
    const tokens = (
      await this.prisma.deviceToken.findMany({
        where: { userId },
        select: { token: true },
        orderBy: { lastSeenAt: 'desc' },
        take: MAX_DEVICES_PER_PUSH,
      })
    ).map((row) => row.token);
    if (tokens.length === 0) return;

    const recipient = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { accountStatus: true, deletedAt: true },
    });
    if (recipient?.accountStatus !== 'ACTIVE' || recipient.deletedAt) return;

    if (await this.isBlockedPair(userId, data.otherUserId)) return;

    const preferences = await this.settings.getPreferences(userId);
    const preferenceKey = PREFERENCE_KEY[type];
    if (preferenceKey && !preferences[preferenceKey]) return;

    const validTokens = tokens.filter((token) => EXPO_TOKEN_SHAPE.test(token));
    const invalidTokens = tokens.filter((token) => !EXPO_TOKEN_SHAPE.test(token));
    if (invalidTokens.length > 0) await this.removeTokens(invalidTokens);
    if (validTokens.length === 0) return;

    const other = await this.prisma.profile.findUnique({
      where: { userId: data.otherUserId },
      select: { displayName: true },
    });
    const content = buildPushContent(type, data, firstName(other?.displayName));

    await this.dispatch(buildPushMessages(validTokens, content), userId);
  }

  private async isBlockedPair(userId: string, otherUserId: string): Promise<boolean> {
    const block = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerUserId: userId, blockedUserId: otherUserId },
          { blockerUserId: otherUserId, blockedUserId: userId },
        ],
      },
      select: { id: true },
    });
    return !!block;
  }

  /** Send in SDK-sized chunks; failures of one chunk do not stop the others. */
  private async dispatch(messages: ExpoPushMessage[], userId: string): Promise<void> {
    const receiptTokens = new Map<string, string>(); // receipt id -> token
    const deadTokens: string[] = [];

    // One chunk at a time keeps within Expo's rate limit
    await inSequence(this.expo.chunkPushNotifications(messages), async (chunk) => {
      try {
        const tickets = await this.expo.sendPushNotificationsAsync(chunk);
        for (const message of readTickets(chunk, tickets, receiptTokens, deadTokens)) {
          this.logger.warn(`Expo push ticket error: ${message}`);
        }
      } catch (error) {
        this.logger.warn(`Expo push chunk failed: ${this.describe(error)}`);
      }
    });

    if (deadTokens.length > 0) await this.removeTokens(deadTokens);
    if (receiptTokens.size > 0) await this.receipts.scheduleReceiptCheck(receiptTokens, userId);
  }

  // --- Receipts (delegated to PushReceiptProcessor) ---------------------

  /**
   * Check the receipts that are due. A claimed entry is removed once its lookup succeeded (or it
   * is malformed / older than Expo keeps receipts); a failed lookup leaves it claimed, so it comes
   * back after the claim lease runs out. Never throws. Returns how many entries were finished.
   */
  processDueReceipts(now: number = Date.now()): Promise<number> {
    return this.receipts.processDueReceipts(now);
  }

  /**
   * Delete the tokens whose receipt says DeviceNotRegistered. Never throws. Returns the receipt
   * ids whose lookup went through (the others should be retried).
   */
  checkReceipts(receiptTokens: ReadonlyMap<string, string>): Promise<string[]> {
    return this.receipts.checkReceipts(receiptTokens);
  }

  private async removeTokens(tokens: string[]): Promise<void> {
    try {
      await this.prisma.deviceToken.deleteMany({ where: { token: { in: tokens } } });
    } catch (error) {
      this.logger.warn(`Removing dead device tokens failed: ${this.describe(error)}`);
    }
  }

  private describe(error: unknown): string {
    return describeError(error);
  }
}
