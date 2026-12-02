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
import * as crypto from 'crypto';
import type { Expo, ExpoPushMessage, ExpoPushTicket } from 'expo-server-sdk';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { DelayedQueueService } from '../../../common/redis/delayed-queue.service';
import {
  DatePlanNotificationData,
  DatePlanPushKind,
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
/** How often each instance looks for receipt checks that are due. */
export const RECEIPT_POLL_INTERVAL_MS = 60 * 1000;
/** A claimed entry that was not finished (crash, Expo error) is retried after this long. */
export const RECEIPT_CLAIM_LEASE_MS = 5 * 60 * 1000;
/** Expo keeps receipts for 24h; older entries are dropped instead of retried. */
export const RECEIPT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const RECEIPT_BATCH_SIZE = 500;
/** A push goes to the most recently used devices of a user, at most this many. */
export const MAX_DEVICES_PER_PUSH = 20;
const RECEIPT_QUEUE = 'push-receipts';

/** One-way id of a push token, safe to keep in the shared queue. */
const hashToken = (token: string): string =>
  crypto.createHash('sha256').update(token).digest('hex').slice(0, 32);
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

export interface DatePlanPushEvent {
  conversationId: string;
  planId: string;
  kind: DatePlanPushKind;
  /** The person who proposed, answered or cancelled; the other participant is notified. */
  actorId: string;
  /** Same meaning as in {@link NewMessageEvent}. */
  presentUserIds: readonly string[];
}

export interface ConversationClosedPushEvent {
  conversationId: string;
  /** The person who closed the conversation; the other participant is notified. */
  closedBy: string;
  /** Same meaning as in {@link NewMessageEvent}. */
  presentUserIds: readonly string[];
}

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private receiptPoller?: NodeJS.Timeout;
  private processingReceipts = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: NotificationSettingsService,
    @Inject(EXPO_PUSH_CLIENT) private readonly expo: ExpoPushClient,
    /** Pending receipt checks live here (Redis; in-process fallback without it). */
    private readonly queue: DelayedQueueService
  ) {}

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

  /**
   * The other participant of the person who changed a date plan, unless they are watching the
   * conversation. Silent cancellations (block, close) never come through here. Never throws.
   */
  async notifyDatePlan(event: DatePlanPushEvent): Promise<void> {
    try {
      const conversation = await this.prisma.conversation.findUnique({
        where: { id: event.conversationId },
        select: { match: { select: { user1Id: true, user2Id: true, status: true } } },
      });
      if (!conversation || conversation.match.status !== 'ACTIVE') return;

      const { user1Id, user2Id } = conversation.match;
      if (event.actorId !== user1Id && event.actorId !== user2Id) return;
      const recipientId = event.actorId === user1Id ? user2Id : user1Id;
      if (event.presentUserIds.includes(recipientId)) return;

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
        select: { match: { select: { user1Id: true, user2Id: true, status: true } } },
      });
      if (!conversation || conversation.match.status !== 'UNMATCHED') return;

      const { user1Id, user2Id } = conversation.match;
      if (event.closedBy !== user1Id && event.closedBy !== user2Id) return;
      const recipientId = event.closedBy === user1Id ? user2Id : user1Id;
      if (event.presentUserIds.includes(recipientId)) return;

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
    if (!recipient || recipient.accountStatus !== 'ACTIVE' || recipient.deletedAt) return;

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
    await this.dispatch(messages, userId);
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

    for (const chunk of this.expo.chunkPushNotifications(messages)) {
      try {
        const tickets = await this.expo.sendPushNotificationsAsync(chunk);
        this.readTickets(chunk, tickets, receiptTokens, deadTokens);
      } catch (error) {
        this.logger.warn(`Expo push chunk failed: ${this.describe(error)}`);
      }
    }

    if (deadTokens.length > 0) await this.removeTokens(deadTokens);
    if (receiptTokens.size > 0) await this.scheduleReceiptCheck(receiptTokens, userId);
  }

  private readTickets(
    chunk: ExpoPushMessage[],
    tickets: ExpoPushTicket[],
    receiptTokens: Map<string, string>,
    deadTokens: string[]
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

  // The 15-minute receipt check is persisted in a delayed queue (Redis sorted set by due time), so
  // a restart or deploy inside that window no longer drops it, and with several instances exactly
  // one of them checks each entry. Every instance runs processDueReceipts() on a short interval.
  // Without Redis the queue is in-process again (single instance; lost on restart).
  private async scheduleReceiptCheck(
    receiptTokens: ReadonlyMap<string, string>,
    userId: string
  ): Promise<void> {
    const now = Date.now();
    const dueAt = now + RECEIPT_CHECK_DELAY_MS;
    try {
      await Promise.all(
        [...receiptTokens].map(([id, token]) =>
          // The queue (Redis) never holds the raw push token: a hash plus the owner, resolved when due
          this.queue.schedule(
            RECEIPT_QUEUE,
            JSON.stringify({ id, u: userId, h: hashToken(token), at: now }),
            dueAt
          )
        )
      );
    } catch (error) {
      this.logger.warn(`Scheduling receipt checks failed: ${this.describe(error)}`);
    }
  }

  /**
   * Check the receipts that are due. A claimed entry is removed once its lookup succeeded (or it
   * is malformed / older than Expo keeps receipts); a failed lookup leaves it claimed, so it comes
   * back after the claim lease runs out. Never throws. Returns how many entries were finished.
   */
  async processDueReceipts(now: number = Date.now()): Promise<number> {
    if (this.processingReceipts) return 0;
    this.processingReceipts = true;
    try {
      const members = await this.queue.claimDue(
        RECEIPT_QUEUE,
        RECEIPT_BATCH_SIZE,
        RECEIPT_CLAIM_LEASE_MS,
        now
      );
      if (members.length === 0) return 0;

      const finished: string[] = [];
      const open: Array<{ member: string; id: string; userId: string; hash: string }> = [];
      for (const member of members) {
        const entry = this.parseReceiptEntry(member);
        if (!entry || now - entry.at > RECEIPT_MAX_AGE_MS) {
          finished.push(member);
        } else {
          open.push({ member, id: entry.id, userId: entry.u, hash: entry.h });
        }
      }

      // The raw push tokens are not in the queue: look them up by owner and match the hash. An
      // entry whose token is gone (deleted since) has nothing left to clean up: finished.
      const tokenByHash = await this.resolveTokens(open.map((entry) => entry.userId));
      const toCheck = new Map<string, string>(); // receipt id -> token
      const memberOfId = new Map<string, string>();
      for (const entry of open) {
        const token = tokenByHash.get(entry.hash);
        if (token) {
          toCheck.set(entry.id, token);
          memberOfId.set(entry.id, entry.member);
        } else {
          finished.push(entry.member);
        }
      }

      const checked = toCheck.size > 0 ? await this.checkReceipts(toCheck) : [];
      for (const id of checked) {
        const member = memberOfId.get(id);
        if (member) finished.push(member);
      }
      await this.queue.ack(RECEIPT_QUEUE, finished);
      return finished.length;
    } catch (error) {
      this.logger.warn(`Processing receipt checks failed: ${this.describe(error)}`);
      return 0;
    } finally {
      this.processingReceipts = false;
    }
  }

  /**
   * Delete the tokens whose receipt says DeviceNotRegistered. Never throws. Returns the receipt
   * ids whose lookup went through (the others should be retried).
   */
  async checkReceipts(receiptTokens: ReadonlyMap<string, string>): Promise<string[]> {
    const deadTokens: string[] = [];
    const checked: string[] = [];
    for (const ids of this.expo.chunkPushNotificationReceiptIds([...receiptTokens.keys()])) {
      try {
        const receipts = await this.expo.getPushNotificationReceiptsAsync(ids);
        checked.push(...ids);
        for (const [id, receipt] of Object.entries(receipts)) {
          if (receipt.status !== 'error') continue;
          const token = receiptTokens.get(id);
          if (receipt.details?.error === 'DeviceNotRegistered' && token) {
            deadTokens.push(token);
          } else {
            this.logger.warn(
              `Expo push receipt error: ${receipt.details?.error ?? receipt.message}`
            );
          }
        }
      } catch (error) {
        this.logger.warn(`Expo receipt check failed: ${this.describe(error)}`);
      }
    }
    if (deadTokens.length > 0) await this.removeTokens(deadTokens);
    return checked;
  }

  /** hash of a device token -> the token, for the devices of these users. Lookup errors propagate. */
  private async resolveTokens(userIds: readonly string[]): Promise<Map<string, string>> {
    const byHash = new Map<string, string>();
    if (userIds.length === 0) return byHash;
    const rows = await this.prisma.deviceToken.findMany({
      where: { userId: { in: [...new Set(userIds)] } },
      select: { token: true },
    });
    for (const { token } of rows) byHash.set(hashToken(token), token);
    return byHash;
  }

  private parseReceiptEntry(
    member: string
  ): { id: string; u: string; h: string; at: number } | null {
    try {
      const entry = JSON.parse(member) as { id?: unknown; u?: unknown; h?: unknown; at?: unknown };
      if (
        typeof entry.id === 'string' &&
        typeof entry.u === 'string' &&
        typeof entry.h === 'string' &&
        typeof entry.at === 'number'
      ) {
        return { id: entry.id, u: entry.u, h: entry.h, at: entry.at };
      }
    } catch {
      // fall through: dropped as malformed
    }
    return null;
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
