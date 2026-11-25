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

import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import type { Expo, ExpoPushMessage, ExpoPushTicket } from 'expo-server-sdk';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  NotificationData,
  NotificationType,
  PREFERENCE_KEY,
  buildPushContent,
  firstName,
} from '../notification-content';
import { NotificationSettingsService } from './notification-settings.service';

export const EXPO_PUSH_CLIENT = 'EXPO_PUSH_CLIENT';

/** The slice of the Expo SDK client this service uses (easy to fake in tests). */
export type ExpoPushClient = Pick<
  Expo,
  | 'chunkPushNotifications'
  | 'sendPushNotificationsAsync'
  | 'chunkPushNotificationReceiptIds'
  | 'getPushNotificationReceiptsAsync'
>;

/** Expo recommends checking receipts ~15 minutes after sending. */
export const RECEIPT_CHECK_DELAY_MS = 15 * 60 * 1000;
const PUSH_TTL_SECONDS = 24 * 60 * 60; // matches the 24h message expiry
const EXPO_TOKEN_SHAPE = /^(Exponent|Expo)PushToken\[[^\]\s]+\]$/;

export interface NewMessageEvent {
  conversationId: string;
  senderId: string;
  /**
   * Users who are watching this conversation right now: a socket in the room that
   * also reported foreground. Anyone else gets a push.
   */
  presentUserIds: readonly string[];
}

@Injectable()
export class NotificationsService implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly receiptTimers = new Set<NodeJS.Timeout>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: NotificationSettingsService,
    @Inject(EXPO_PUSH_CLIENT) private readonly expo: ExpoPushClient,
  ) {}

  onModuleDestroy(): void {
    this.receiptTimers.forEach((timer) => clearTimeout(timer));
    this.receiptTimers.clear();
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
        select: { match: { select: { user1Id: true, user2Id: true, status: true } } },
      });
      if (!conversation || conversation.match.status !== 'ACTIVE') return;

      const { user1Id, user2Id } = conversation.match;
      if (event.senderId !== user1Id && event.senderId !== user2Id) return;
      const recipientId = event.senderId === user1Id ? user2Id : user1Id;
      if (event.presentUserIds.includes(recipientId)) return;

      await this.send(recipientId, NotificationType.NEW_MESSAGE, {
        otherUserId: event.senderId,
        conversationId: event.conversationId,
      });
    } catch (error) {
      this.logger.warn(`New-message notification failed: ${this.describe(error)}`);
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
    data: NotificationData,
  ): Promise<void> {
    const tokens = (
      await this.prisma.deviceToken.findMany({ where: { userId }, select: { token: true } })
    ).map((row) => row.token);
    if (tokens.length === 0) return;

    const recipient = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { accountStatus: true, deletedAt: true },
    });
    if (!recipient || recipient.accountStatus !== 'ACTIVE' || recipient.deletedAt) return;

    if (await this.isBlockedPair(userId, data.otherUserId)) return;

    const preferences = await this.settings.getPreferences(userId);
    if (!preferences[PREFERENCE_KEY[type]]) return;

    const validTokens = tokens.filter((token) => EXPO_TOKEN_SHAPE.test(token));
    const invalidTokens = tokens.filter((token) => !EXPO_TOKEN_SHAPE.test(token));
    if (invalidTokens.length > 0) await this.removeTokens(invalidTokens);
    if (validTokens.length === 0) return;

    const other = await this.prisma.profile.findUnique({
      where: { userId: data.otherUserId },
      select: { displayName: true },
    });
    const content = buildPushContent(type, data, firstName(other?.displayName));

    const messages: ExpoPushMessage[] = validTokens.map((token) => ({
      to: token,
      title: content.title,
      body: content.body,
      data: content.data,
      sound: 'default',
      priority: 'high',
      ttl: PUSH_TTL_SECONDS,
      channelId: 'default',
    }));
    await this.dispatch(messages);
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
  private async dispatch(messages: ExpoPushMessage[]): Promise<void> {
    const receiptTokens = new Map<string, string>(); // receipt id -> token
    const deadTokens: string[] = [];

    for (const chunk of this.expo.chunkPushNotifications(messages)) {
      try {
        const tickets = await this.expo.sendPushNotificationsAsync(chunk);
        this.readTickets(chunk, tickets, receiptTokens, deadTokens);
      } catch (error) {
        this.logger.warn(`Expo push chunk failed: ${this.describe(error)}`);
      }
    }

    if (deadTokens.length > 0) await this.removeTokens(deadTokens);
    if (receiptTokens.size > 0) this.scheduleReceiptCheck(receiptTokens);
  }

  private readTickets(
    chunk: ExpoPushMessage[],
    tickets: ExpoPushTicket[],
    receiptTokens: Map<string, string>,
    deadTokens: string[],
  ): void {
    tickets.forEach((ticket, index) => {
      const token = chunk[index]?.to;
      if (typeof token !== 'string') return;
      if (ticket.status === 'ok') {
        receiptTokens.set(ticket.id, token);
      } else if (ticket.details?.error === 'DeviceNotRegistered') {
        deadTokens.push(token);
      } else {
        this.logger.warn(`Expo push ticket error: ${ticket.details?.error ?? ticket.message}`);
      }
    });
  }

  // --- Receipts ---------------------------------------------------------

  // MVP: the 15-minute receipt check lives in process memory, so a restart or deploy
  // inside that window drops it. A dead token is then only removed by a later ticket
  // error. Follow-up: persist pending receipt ids (job queue / table).
  private scheduleReceiptCheck(receiptTokens: Map<string, string>): void {
    const timer = setTimeout(() => {
      this.receiptTimers.delete(timer);
      void this.checkReceipts(receiptTokens);
    }, RECEIPT_CHECK_DELAY_MS);
    timer.unref();
    this.receiptTimers.add(timer);
  }

  /** Delete the tokens whose receipt says DeviceNotRegistered. Never throws. */
  async checkReceipts(receiptTokens: ReadonlyMap<string, string>): Promise<void> {
    const deadTokens: string[] = [];
    for (const ids of this.expo.chunkPushNotificationReceiptIds([...receiptTokens.keys()])) {
      try {
        const receipts = await this.expo.getPushNotificationReceiptsAsync(ids);
        for (const [id, receipt] of Object.entries(receipts)) {
          if (receipt.status !== 'error') continue;
          const token = receiptTokens.get(id);
          if (receipt.details?.error === 'DeviceNotRegistered' && token) {
            deadTokens.push(token);
          } else {
            this.logger.warn(`Expo push receipt error: ${receipt.details?.error ?? receipt.message}`);
          }
        }
      } catch (error) {
        this.logger.warn(`Expo receipt check failed: ${this.describe(error)}`);
      }
    }
    if (deadTokens.length > 0) await this.removeTokens(deadTokens);
  }

  private async removeTokens(tokens: string[]): Promise<void> {
    try {
      await this.prisma.deviceToken.deleteMany({ where: { token: { in: tokens } } });
    } catch (error) {
      this.logger.warn(`Removing dead device tokens failed: ${this.describe(error)}`);
    }
  }

  private describe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
