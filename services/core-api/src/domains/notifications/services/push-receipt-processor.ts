/**
 * Receipt scheduling and checking for the Expo push service. A plain helper
 * (not a Nest provider) that NotificationsService creates with its own
 * collaborators and delegates to.
 *
 * The 15-minute receipt check is persisted in a delayed queue (Redis sorted set by due time), so
 * a restart or deploy inside that window no longer drops it, and with several instances exactly
 * one of them checks each entry. Every instance runs processDueReceipts() on a short interval.
 * Without Redis the queue is in-process again (single instance; lost on restart).
 *
 * @module Notifications
 */

import type { Logger } from '@nestjs/common';
import type { PrismaService } from '../../../common/prisma/prisma.service';
import type { DelayedQueueService } from '../../../common/redis/delayed-queue.service';
import {
  RECEIPT_BATCH_SIZE,
  RECEIPT_CHECK_DELAY_MS,
  RECEIPT_CLAIM_LEASE_MS,
  RECEIPT_QUEUE,
  type ExpoPushClient,
} from './notification-push.types';
import { classifyReceiptMembers, describeError, hashToken } from './push-receipts';

export interface ReceiptProcessorDeps {
  prisma: PrismaService;
  expo: ExpoPushClient;
  queue: DelayedQueueService;
  logger: Logger;
  /** Deletes dead device tokens; never throws. */
  removeTokens: (tokens: string[]) => Promise<void>;
}

export class PushReceiptProcessor {
  private processing = false;

  constructor(private readonly deps: ReceiptProcessorDeps) {}

  async scheduleReceiptCheck(
    receiptTokens: ReadonlyMap<string, string>,
    userId: string
  ): Promise<void> {
    const now = Date.now();
    const dueAt = now + RECEIPT_CHECK_DELAY_MS;
    try {
      await Promise.all(
        [...receiptTokens].map(([id, token]) =>
          // The queue (Redis) never holds the raw push token: a hash plus the owner, resolved when due
          this.deps.queue.schedule(
            RECEIPT_QUEUE,
            JSON.stringify({ id, u: userId, h: hashToken(token), at: now }),
            dueAt
          )
        )
      );
    } catch (error) {
      this.deps.logger.warn(`Scheduling receipt checks failed: ${describeError(error)}`);
    }
  }

  /** See NotificationsService.processDueReceipts. */
  async processDueReceipts(now: number): Promise<number> {
    if (this.processing) return 0;
    this.processing = true;
    try {
      const members = await this.deps.queue.claimDue(
        RECEIPT_QUEUE,
        RECEIPT_BATCH_SIZE,
        RECEIPT_CLAIM_LEASE_MS,
        now
      );
      if (members.length === 0) return 0;

      const { finished, open } = classifyReceiptMembers(members, now);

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
      await this.deps.queue.ack(RECEIPT_QUEUE, finished);
      return finished.length;
    } catch (error) {
      this.deps.logger.warn(`Processing receipt checks failed: ${describeError(error)}`);
      return 0;
    } finally {
      this.processing = false;
    }
  }

  /** See NotificationsService.checkReceipts. */
  async checkReceipts(receiptTokens: ReadonlyMap<string, string>): Promise<string[]> {
    const { expo } = this.deps;
    // Chunks are independent and checkChunk never rejects (failures are logged per chunk). A
    // batch holds at most RECEIPT_BATCH_SIZE (500) ids and the SDK chunks receipts by 300, so
    // that is two requests; the SDK also caps concurrent requests itself (6 by default).
    const results = await Promise.all(
      expo
        .chunkPushNotificationReceiptIds([...receiptTokens.keys()])
        .map((ids) => this.checkChunk(ids, receiptTokens))
    );
    const checked = results.flatMap((result) => result.checked);
    const deadTokens = results.flatMap((result) => result.deadTokens);
    if (deadTokens.length > 0) await this.deps.removeTokens(deadTokens);
    return checked;
  }

  /** One Expo receipt call. A failed call counts as unchecked and is only logged. */
  private async checkChunk(
    ids: string[],
    receiptTokens: ReadonlyMap<string, string>
  ): Promise<{ checked: string[]; deadTokens: string[] }> {
    const { expo, logger } = this.deps;
    try {
      const receipts = await expo.getPushNotificationReceiptsAsync(ids);
      const deadTokens: string[] = [];
      for (const [id, receipt] of Object.entries(receipts)) {
        if (receipt.status !== 'error') continue;
        const token = receiptTokens.get(id);
        if (receipt.details?.error === 'DeviceNotRegistered' && token) {
          deadTokens.push(token);
        } else {
          logger.warn(`Expo push receipt error: ${receipt.details?.error ?? receipt.message}`);
        }
      }
      return { checked: ids, deadTokens };
    } catch (error) {
      logger.warn(`Expo receipt check failed: ${describeError(error)}`);
      return { checked: [], deadTokens: [] };
    }
  }

  /** hash of a device token -> the token, for the devices of these users. Lookup errors propagate. */
  private async resolveTokens(userIds: readonly string[]): Promise<Map<string, string>> {
    const byHash = new Map<string, string>();
    if (userIds.length === 0) return byHash;
    const rows = await this.deps.prisma.deviceToken.findMany({
      where: { userId: { in: [...new Set(userIds)] } },
      select: { token: true },
    });
    for (const { token } of rows) byHash.set(hashToken(token), token);
    return byHash;
  }
}
