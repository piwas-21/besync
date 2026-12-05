/**
 * Entitlement Service
 *
 * Writes premium entitlement (User.subscriptionTier / subscriptionExpires + Subscription rows).
 * Used by the RevenueCat webhook, POST /subscription/sync and pause/resume.
 *
 * Model (one canonical layout):
 * - Each purchased pass is one Subscription row (ledger). A user's LIVE passes (ACTIVE or
 *   FROZEN) are always laid back-to-back in purchase order. After EVERY grant, pause, resume,
 *   refund or move the live passes are re-laid (see relay): each keeps exactly the time it still
 *   has left, so what a pass has left is always readable from its own window and the sum of the
 *   live passes' remaining time equals the user's remaining entitlement.
 *   - active:  windows start at "now", User.subscriptionExpires = end of the last pass
 *   - paused:  windows start at frozenAt (time does not pass), User.subscriptionExpires = null
 * - Stacking: a new pass is appended after the last one (= max(now, expiry) + days).
 * - Pause stores nothing but the layout; resume re-lays from now, so no time is ever gained
 *   or lost (all maths in ms). A purchase made while paused stays paused: its days are added to
 *   the saved time and the passes resume together.
 * - A refund (or revoke by transfer) removes exactly the time that pass still has left.
 *   A refund that arrives before its purchase is stored as a zero-day REFUNDED row, so the
 *   purchase is never granted later.
 * - A pass revoked by a transfer is EXPIRED with its remaining time banked in its window
 *   length; if the purchase is reclaimed it gets that time back.
 * - A store transaction is granted AT MOST ONCE, EVER: the first grant writes a permanent marker
 *   `txn:<transactionId>` in payment_webhook_events (same transaction, under the advisory lock
 *   below, no FK, never cleaned up), so even after the account and its Subscription rows are
 *   deleted the purchase cannot be granted again to another account. A late grant (late webhook,
 *   /sync restore) is a normal grant: full days, appended after the existing passes. A TRANSFER
 *   only moves an existing row and never needs a new grant.
 * - Pauses are counted per user, from an append-only pause log in payment_webhook_events
 *   (ids `pause:<userId>:<n>`, see pauseCount); a transferred pass never moves them. When a user
 *   has no log yet, the legacy per-pass Subscription.freezeCount (max over their passes) seeds it.
 * - A refund for a purchase we cannot attribute to a user (anonymous / unknown app_user_id) is
 *   stored as a marker in payment_webhook_events keyed by the transaction id; the purchase is
 *   never granted afterwards (webhook or /sync). A grant and such a refund of the same
 *   transaction are serialised by a transaction-scoped advisory lock (lockTransaction): the
 *   grant looks for the ledger row / marker only AFTER taking it, and the refund records its
 *   marker only if no ledger row appeared meanwhile.
 * - All writes for a user run under a row lock on users (SELECT ... FOR UPDATE). Locks are taken
 *   in globally sorted id order: lockPurchaseOwners takes the whole set of users a unit of work
 *   touches in ONE call before any work, and lockUsers refuses (retryable 409) to take a lock
 *   lower than one the transaction already holds. Order of lock kinds: user rows, then the
 *   per-transaction advisory lock (a refund only ever holds the advisory lock).
 *
 * Every method that takes `tx` must be called inside prisma.$transaction.
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';
import type { Subscription } from '../../../../prisma/generated/prisma/client';
import {
  SubscriptionEnvironment,
  SubscriptionStatus,
} from '../../../../prisma/generated/prisma/enums';
import { RevenueCatPurchase } from './revenuecat.client';
import { DEFAULT_MAX_FREEZES } from '../subscription.utils';
import { detachRow } from './entitlement-layout';
import { grantPass } from './entitlement-grant';
import { EntitlementLocks } from './entitlement-locks';
import { recordPendingRefund, recordRefundMarker } from './entitlement-markers';
import { countPauses, countPausesUsed, pauseLocked, resumeLocked } from './entitlement-pause';
import { lockUngrantedTransactions, reconcileRows } from './entitlement-reconcile';
import { LIVE_STATUSES, PurchaseOwnerChangedError } from './entitlement.types';
import type {
  EntitlementTx,
  GrantOutcome,
  PendingRefund,
  PurchaseInput,
  RefundOutcome,
} from './entitlement.types';

export { grantedTransactionKey, pendingRefundKey } from './entitlement-markers';
export { PurchaseOwnerChangedError } from './entitlement.types';
export type {
  EntitlementTx,
  GrantOutcome,
  PendingRefund,
  PurchaseInput,
  RefundOutcome,
} from './entitlement.types';

@Injectable()
export class EntitlementService {
  private readonly logger = new Logger(EntitlementService.name);
  private readonly locks = new EntitlementLocks();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService
  ) {}

  /**
   * Sandbox purchases are accepted only in development/test, or when
   * REVENUECAT_ALLOW_SANDBOX=true. Everything else (production, staging, unset) rejects them.
   */
  isSandboxAllowed(): boolean {
    if (this.config.get<string>('REVENUECAT_ALLOW_SANDBOX') === 'true') return true;
    const env = this.config.get<string>('NODE_ENV');
    return env === 'development' || env === 'test';
  }

  /**
   * Pauses a user has used (log only). The pause log is append-only with contiguous ids per user
   * (`pause:<userId>:1`, `:2`, ...), so the count is the number of consecutive ids found; at most
   * `cap` ids read in one query, and independent of which passes the user owns now.
   */
  pausesUsed(
    db: Pick<PrismaService, 'paymentWebhookEvent'>,
    userId: string,
    cap: number = DEFAULT_MAX_FREEZES
  ): Promise<number> {
    return countPausesUsed(db, userId, cap);
  }

  /**
   * Pauses used by a user, and how many of them come only from the legacy per-pass counter.
   * The log wins; with an empty log the legacy Subscription.freezeCount (max over the user's
   * passes) is the starting point, read-time only. pause() writes the seed into the log.
   */
  pauseCount(
    db: Pick<PrismaService, 'paymentWebhookEvent'>,
    userId: string,
    rows: ReadonlyArray<{ freezeCount?: number | null; maxFreezes: number }>
  ): Promise<{ used: number; legacy: number }> {
    return countPauses(db, userId, rows);
  }

  /** Locks user rows in globally sorted id order (see EntitlementLocks.lockUsers). */
  lockUsers(tx: EntitlementTx, userIds: readonly string[]): Promise<void> {
    return this.locks.lockUsers(tx, userIds);
  }

  /** Locks `userIds` plus the current owners of the given transactions in one sorted call. */
  lockPurchaseOwners(
    tx: EntitlementTx,
    userIds: readonly string[],
    transactionIds: readonly string[]
  ): Promise<void> {
    return this.locks.lockPurchaseOwners(tx, userIds, transactionIds);
  }

  // ---------------------------------------------------------------------------
  // Purchases
  // ---------------------------------------------------------------------------

  /** Grants a purchased pass, idempotent on the store transaction id. */
  grantPurchase(
    tx: EntitlementTx,
    userId: string,
    input: PurchaseInput,
    now: Date = new Date()
  ): Promise<GrantOutcome> {
    return grantPass(tx, this.locks, userId, input, now);
  }

  /**
   * Marks a pass REFUNDED and removes exactly the time it still has left.
   * If the purchase is unknown and `pending` is given, a zero-day REFUNDED row is recorded so
   * the purchase is never granted when it arrives later.
   */
  async refundPurchase(
    tx: EntitlementTx,
    transactionId: string,
    now: Date = new Date(),
    pending?: PendingRefund
  ): Promise<RefundOutcome> {
    const found = await tx.subscription.findUnique({
      where: { storeTransactionId: transactionId },
    });

    if (!found) {
      if (!pending) return 'unknown_transaction';
      // Serialise with a grant of the same transaction; if it committed a row meanwhile, fail
      // (nothing written) and let the retry refund that row.
      await this.locks.lockTransaction(tx, transactionId);
      const raced = await tx.subscription.findUnique({
        where: { storeTransactionId: transactionId },
        select: { id: true },
      });
      if (raced) throw new PurchaseOwnerChangedError();
      return pending.userId !== null
        ? recordPendingRefund(tx, pending.userId, pending.input, now, this.logger)
        : recordRefundMarker(tx, transactionId, pending.appUserId, this.logger);
    }
    if (found.status === SubscriptionStatus.REFUNDED) return 'duplicate';

    await this.lockUsers(tx, [found.userId]);
    // Re-read under the lock: a concurrent refund may have won the race, or the pass moved.
    const row = await tx.subscription.findUnique({ where: { id: found.id } });
    if (!row || row.status === SubscriptionStatus.REFUNDED) return 'duplicate';
    if (row.userId !== found.userId) throw new PurchaseOwnerChangedError();

    await detachRow(tx, row, SubscriptionStatus.REFUNDED, now);
    return 'refunded';
  }

  /**
   * Revokes the pass of a user it was transferred away from (RevenueCat TRANSFER) when the
   * purchase is not owned by a known user anymore. Its remaining time is banked on the row.
   */
  async revokeTransferred(
    tx: EntitlementTx,
    row: Subscription,
    now: Date = new Date()
  ): Promise<void> {
    await this.lockUsers(tx, [row.userId]);
    const fresh = await tx.subscription.findUnique({ where: { id: row.id } });
    if (!fresh || !LIVE_STATUSES.includes(fresh.status as (typeof LIVE_STATUSES)[number])) return;
    if (fresh.userId !== row.userId) throw new PurchaseOwnerChangedError();
    await detachRow(tx, fresh, SubscriptionStatus.EXPIRED, now);
  }

  /**
   * Makes `userId` own every given RevenueCat purchase: missing ones are granted, ones owned
   * by another user are moved (their remaining time goes with them), and a pass this user lost
   * through a transfer is given back with the time it had left. Idempotent.
   */
  async reconcilePurchases(
    tx: EntitlementTx,
    userId: string,
    purchases: readonly RevenueCatPurchase[],
    now: Date = new Date()
  ): Promise<{ granted: number; moved: number }> {
    const usable = this.usablePurchases(purchases);

    // Lock every user involved up front, in one sorted call (re-entrant when a caller such as
    // the TRANSFER handler already locked the whole set).
    await this.lockPurchaseOwners(
      tx,
      [userId],
      usable.map((p) => p.transactionId)
    );

    await lockUngrantedTransactions(tx, this.locks, usable);
    return reconcileRows(tx, { locks: this.locks, logger: this.logger }, userId, usable, now);
  }

  /**
   * Takes the advisory locks of every ungranted purchase in ONE statement, in lock-id order. A
   * caller that reconciles several users in a row (TRANSFER) calls this once for ALL their
   * purchases, after the user locks, so the order is global; each reconcilePurchases call then
   * finds its keys already held and locks nothing.
   */
  lockUngrantedPurchases(
    tx: EntitlementTx,
    purchases: readonly RevenueCatPurchase[]
  ): Promise<void> {
    return lockUngrantedTransactions(tx, this.locks, this.usablePurchases(purchases));
  }

  private usablePurchases(purchases: readonly RevenueCatPurchase[]): RevenueCatPurchase[] {
    return purchases.filter(
      (p) => p.environment !== SubscriptionEnvironment.SANDBOX || this.isSandboxAllowed()
    );
  }

  // ---------------------------------------------------------------------------
  // Pause / resume (Flex Premium)
  // ---------------------------------------------------------------------------

  async pause(userId: string, now: Date = new Date()): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUsers(tx, [userId]);
      await pauseLocked(tx, userId, now);
    });
  }

  async resume(userId: string, now: Date = new Date()): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUsers(tx, [userId]);
      await resumeLocked(tx, userId, now);
    });
  }
}
