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
 *   or lost (all maths in ms). A purchase made while paused resumes automatically.
 * - A refund (or revoke by transfer) removes exactly the time that pass still has left.
 *   A refund that arrives before its purchase is stored as a zero-day REFUNDED row, so the
 *   purchase is never granted later.
 * - A pass revoked by a transfer is EXPIRED with its remaining time banked in its window
 *   length; if the purchase is reclaimed it gets that time back.
 * - All writes for a user run under a row lock on users (SELECT ... FOR UPDATE); when several
 *   users are involved they are locked in sorted id order.
 *
 * Every method that takes `tx` must be called inside prisma.$transaction.
 */

import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';
import type { Subscription } from '../../../../prisma/generated/prisma/client';
import {
  SubscriptionEnvironment,
  SubscriptionStatus,
  SubscriptionStore,
  SubscriptionTier,
} from '../../../../prisma/generated/prisma/enums';
import { getPremiumProduct } from '../subscription.products';
import { RevenueCatPurchase } from './revenuecat.client';
import { DAY_MS, freezeAllowance, passRemainingMs } from '../subscription.utils';

export type EntitlementTx = Pick<
  PrismaService,
  'user' | 'subscription' | 'paymentWebhookEvent' | '$queryRaw'
>;

export interface PurchaseInput {
  transactionId: string;
  productId: string;
  store: SubscriptionStore;
  environment: SubscriptionEnvironment;
  amount?: number | null;
  currency?: string | null;
}

export type GrantOutcome = 'granted' | 'duplicate' | 'unknown_product' | 'unknown_user';
export type RefundOutcome = 'refunded' | 'duplicate' | 'recorded_pending' | 'unknown_transaction';

interface Pass {
  row: Subscription;
  remMs: number;
}

interface Layout {
  /** The user's passes are paused; windows are measured from this moment. */
  frozenAt: Date | null;
  passes: Pass[];
}

const LIVE_STATUSES = [SubscriptionStatus.ACTIVE, SubscriptionStatus.FROZEN];

const byPurchaseOrder = (a: Pass, b: Pass): number =>
  a.row.createdAt.getTime() - b.row.createdAt.getTime() || (a.row.id < b.row.id ? -1 : 1);

@Injectable()
export class EntitlementService {
  private readonly logger = new Logger(EntitlementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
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

  /** Locks user rows (FOR UPDATE) in sorted id order, so concurrent multi-user work cannot deadlock. */
  async lockUsers(tx: EntitlementTx, userIds: readonly string[]): Promise<void> {
    for (const id of [...new Set(userIds)].sort()) {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
    }
  }

  // ---------------------------------------------------------------------------
  // Purchases
  // ---------------------------------------------------------------------------

  /** Grants a purchased pass, idempotent on the store transaction id. */
  async grantPurchase(
    tx: EntitlementTx,
    userId: string,
    input: PurchaseInput,
    now: Date = new Date(),
  ): Promise<GrantOutcome> {
    const product = getPremiumProduct(input.productId);
    if (!product) return 'unknown_product';

    const existing = await tx.subscription.findUnique({
      where: { storeTransactionId: input.transactionId },
      select: { id: true },
    });
    // Also true for a refund that arrived first (zero-day REFUNDED row): never granted.
    if (existing) return 'duplicate';

    await this.lockUsers(tx, [userId]);
    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) return 'unknown_user';

    // Reading the layout first resumes a paused subscription: its saved time stays in front.
    const layout = await this.loadLayout(tx, userId, now);
    const row = await tx.subscription.create({
      data: {
        userId,
        tier: product.tier,
        startDate: now,
        endDate: now,
        totalDays: product.days,
        remainingDays: product.days,
        store: input.store,
        productId: product.productId,
        storeTransactionId: input.transactionId,
        environment: input.environment,
        status: SubscriptionStatus.ACTIVE,
        amount: input.amount ?? null,
        ...(input.currency && input.currency.length === 3 ? { currency: input.currency.toUpperCase() } : {}),
      },
    });
    await this.relay(tx, userId, [...layout.passes, { row, remMs: product.days * DAY_MS }], null, now);
    return 'granted';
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
    pending?: { userId: string; input: PurchaseInput },
  ): Promise<RefundOutcome> {
    const found = await tx.subscription.findUnique({ where: { storeTransactionId: transactionId } });

    if (!found) {
      return pending ? this.recordPendingRefund(tx, pending.userId, pending.input, now) : 'unknown_transaction';
    }
    if (found.status === SubscriptionStatus.REFUNDED) return 'duplicate';

    await this.lockUsers(tx, [found.userId]);
    // Re-read under the lock: a concurrent refund may have won the race.
    const row = await tx.subscription.findUnique({ where: { id: found.id } });
    if (!row || row.status === SubscriptionStatus.REFUNDED) return 'duplicate';

    await this.detachRow(tx, row, SubscriptionStatus.REFUNDED, now);
    return 'refunded';
  }

  /**
   * Revokes the pass of a user it was transferred away from (RevenueCat TRANSFER) when the
   * purchase is not owned by a known user anymore. Its remaining time is banked on the row.
   */
  async revokeTransferred(tx: EntitlementTx, row: Subscription, now: Date = new Date()): Promise<void> {
    await this.lockUsers(tx, [row.userId]);
    const fresh = await tx.subscription.findUnique({ where: { id: row.id } });
    if (!fresh || !LIVE_STATUSES.includes(fresh.status as typeof LIVE_STATUSES[number])) return;
    await this.detachRow(tx, fresh, SubscriptionStatus.EXPIRED, now);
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
    now: Date = new Date(),
  ): Promise<{ granted: number; moved: number }> {
    const usable = purchases.filter(
      (p) => p.environment !== SubscriptionEnvironment.SANDBOX || this.isSandboxAllowed(),
    );

    // Lock every user involved up front, in sorted order.
    const owners = new Set<string>([userId]);
    for (const purchase of usable) {
      const row = await tx.subscription.findUnique({
        where: { storeTransactionId: purchase.transactionId },
        select: { userId: true },
      });
      if (row) owners.add(row.userId);
    }
    await this.lockUsers(tx, [...owners]);

    let granted = 0;
    let moved = 0;
    for (const purchase of usable) {
      const row = await tx.subscription.findUnique({ where: { storeTransactionId: purchase.transactionId } });

      if (!row) {
        const outcome = await this.grantPurchase(
          tx,
          userId,
          {
            transactionId: purchase.transactionId,
            productId: purchase.productId,
            store: purchase.store,
            environment: purchase.environment,
          },
          now,
        );
        if (outcome === 'granted') granted += 1;
      } else if (row.status === SubscriptionStatus.REFUNDED) {
        continue;
      } else if (row.userId !== userId) {
        await this.moveRow(tx, row, userId, now);
        moved += 1;
      } else if (row.status === SubscriptionStatus.EXPIRED && passRemainingMs(row, now) > 0) {
        // Revoked by a transfer, now reclaimed by the same user: give the banked time back.
        await this.attachRow(tx, row, userId, passRemainingMs(row, now), now);
        moved += 1;
      }
    }
    return { granted, moved };
  }

  // ---------------------------------------------------------------------------
  // Pause / resume (Flex Premium)
  // ---------------------------------------------------------------------------

  async pause(userId: string, now: Date = new Date()): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUsers(tx, [userId]);
      const layout = await this.loadLayout(tx, userId, now);
      if (layout.frozenAt) {
        throw new ConflictException('Your Premium is already paused');
      }
      const live = layout.passes.filter((p) => p.remMs > 0);
      if (live.length === 0) {
        throw new ConflictException('You have no active Premium to pause');
      }

      const allowance = freezeAllowance(await tx.subscription.findMany({ where: { userId } }));
      if (allowance.left <= 0) {
        throw new ConflictException('You have used all your pauses');
      }

      // Re-lay from now with everything frozen: the windows now hold the saved time exactly.
      const kept = await this.relay(tx, userId, layout.passes, now, now);
      await tx.subscription.update({
        where: { id: kept[0]!.id },
        data: { freezeCount: { increment: 1 } },
      });
    });
  }

  async resume(userId: string, now: Date = new Date()): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUsers(tx, [userId]);
      const layout = await this.loadLayout(tx, userId, now);
      if (!layout.frozenAt) {
        throw new ConflictException('Your Premium is not paused');
      }
      await this.relay(tx, userId, layout.passes, null, now);
    });
  }

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  /** Loads the user's live passes with the time each has left. */
  private async loadLayout(tx: EntitlementTx, userId: string, now: Date): Promise<Layout> {
    const live = await tx.subscription.findMany({
      where: { userId, status: { in: LIVE_STATUSES } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const frozen = live.find((r) => r.isFrozen);
    const frozenAt = frozen ? (frozen.frozenAt ?? now) : null;
    const passes = live.map((row) => ({ row, remMs: passRemainingMs(row, now) }));
    return { frozenAt, passes };
  }

  /**
   * Re-lays `passes` back-to-back in purchase order and updates the user's aggregate.
   * `frozenAt` set: paused layout (windows start there, expiry cleared); null: active layout
   * (windows start at `now`, expiry = end of the last pass). Passes with nothing left become
   * EXPIRED. Returns the rows that stay live.
   */
  private async relay(
    tx: EntitlementTx,
    userId: string,
    passes: Pass[],
    frozenAt: Date | null,
    now: Date,
  ): Promise<Subscription[]> {
    const base = frozenAt ?? now;
    let cursor = base.getTime();
    const kept: Subscription[] = [];

    for (const pass of [...passes].sort(byPurchaseOrder)) {
      if (pass.remMs <= 0) {
        await tx.subscription.update({
          where: { id: pass.row.id },
          data: { status: SubscriptionStatus.EXPIRED, isFrozen: false, frozenAt: null, startDate: base, endDate: base, remainingDays: 0 },
        });
        continue;
      }
      const startDate = new Date(cursor);
      cursor += pass.remMs;
      kept.push(
        await tx.subscription.update({
          where: { id: pass.row.id },
          data: {
            startDate,
            endDate: new Date(cursor),
            remainingDays: Math.ceil(pass.remMs / DAY_MS),
            isFrozen: frozenAt !== null,
            frozenAt,
            status: frozenAt ? SubscriptionStatus.FROZEN : SubscriptionStatus.ACTIVE,
          },
        }),
      );
    }

    const last = kept[kept.length - 1];
    await tx.user.update({
      where: { id: userId },
      data: last
        ? { subscriptionTier: last.tier, subscriptionExpires: frozenAt ? null : new Date(cursor) }
        : { subscriptionTier: SubscriptionTier.FREE, subscriptionExpires: null },
    });
    return kept;
  }

  /**
   * Takes a pass out of its user's layout and gives it `status`:
   * REFUNDED loses its time; EXPIRED banks it in the window length (see passRemainingMs).
   * Returns the time the pass still had left.
   */
  private async detachRow(
    tx: EntitlementTx,
    row: Subscription,
    status: SubscriptionStatus,
    now: Date,
  ): Promise<number> {
    const layout = await this.loadLayout(tx, row.userId, now);
    const mine = layout.passes.find((p) => p.row.id === row.id);
    const remMs = mine ? mine.remMs : passRemainingMs(row, now);

    if (mine) {
      await this.relay(
        tx,
        row.userId,
        layout.passes.filter((p) => p.row.id !== row.id),
        layout.frozenAt,
        now,
      );
    }

    const banked = status === SubscriptionStatus.EXPIRED ? remMs : 0;
    await tx.subscription.update({
      where: { id: row.id },
      data: {
        status,
        isFrozen: false,
        frozenAt: null,
        startDate: now,
        endDate: new Date(now.getTime() + banked),
        remainingDays: Math.ceil(banked / DAY_MS),
      },
    });
    return remMs;
  }

  /** Moves a pass to another user together with the time it has left. */
  private async moveRow(tx: EntitlementTx, row: Subscription, toUserId: string, now: Date): Promise<void> {
    await this.lockUsers(tx, [row.userId, toUserId]);
    const fresh = await tx.subscription.findUnique({ where: { id: row.id } });
    if (!fresh || fresh.userId === toUserId || fresh.status === SubscriptionStatus.REFUNDED) return;

    // Measured on the sender's own layout (from frozenAt when the sender is paused).
    const remMs = await this.detachRow(tx, fresh, SubscriptionStatus.EXPIRED, now);

    const target = await tx.user.findUnique({ where: { id: toUserId }, select: { id: true } });
    if (!target) {
      this.logger.warn(`Transfer target ${toUserId} not found; pass ${fresh.id} stays revoked`);
      return;
    }
    const detached = await tx.subscription.findUnique({ where: { id: fresh.id } });
    await this.attachRow(tx, detached!, toUserId, remMs, now);
  }

  /** Puts a pass (with `remMs` left) into `userId`'s layout; with nothing left it only changes owner. */
  private async attachRow(
    tx: EntitlementTx,
    row: Subscription,
    userId: string,
    remMs: number,
    now: Date,
  ): Promise<void> {
    await this.lockUsers(tx, [userId]);
    if (remMs <= 0) {
      await tx.subscription.update({
        where: { id: row.id },
        data: { userId, status: SubscriptionStatus.EXPIRED, isFrozen: false, frozenAt: null, startDate: now, endDate: now },
      });
      return;
    }

    const layout = await this.loadLayout(tx, userId, now);
    const moved = await tx.subscription.update({
      where: { id: row.id },
      data: { userId, status: layout.frozenAt ? SubscriptionStatus.FROZEN : SubscriptionStatus.ACTIVE },
    });
    await this.relay(tx, userId, [...layout.passes, { row: moved, remMs }], layout.frozenAt, now);
  }

  /** Stores a refund that arrived before its purchase, so the purchase is never granted. */
  private async recordPendingRefund(
    tx: EntitlementTx,
    userId: string,
    input: PurchaseInput,
    now: Date,
  ): Promise<RefundOutcome> {
    const product = getPremiumProduct(input.productId);
    if (!product) return 'unknown_transaction';
    await tx.subscription.create({
      data: {
        userId,
        tier: product.tier,
        startDate: now,
        endDate: now,
        totalDays: 0,
        remainingDays: 0,
        store: input.store,
        productId: product.productId,
        storeTransactionId: input.transactionId,
        environment: input.environment,
        status: SubscriptionStatus.REFUNDED,
      },
    });
    this.logger.warn(`Refund for ${input.transactionId} arrived before its purchase; recorded as pending`);
    return 'recorded_pending';
  }
}
