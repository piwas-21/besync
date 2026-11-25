/**
 * Entitlement Service
 *
 * Writes premium entitlement (User.subscriptionTier / subscriptionExpires + Subscription rows).
 * Used by the RevenueCat webhook, POST /subscription/sync and pause/resume.
 *
 * Model:
 * - Each purchased pass is one Subscription row (ledger). Passes STACK:
 *   new expiry = max(now, current expiry) + pass days.
 * - A pause (freeze) stores the remaining days on one "anchor" row (isFrozen) and clears
 *   User.subscriptionExpires, so the user is not premium while paused. Resume sets
 *   expiry = now + remaining days. A purchase made while paused resumes automatically.
 * - A refund (or a pass moved away by a transfer) removes only the UNCONSUMED part of
 *   that pass from the entitlement, so a late refund never eats into other passes.
 * - All writes for a user run under a row lock on users (SELECT ... FOR UPDATE).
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
import {
  DAY_MS,
  addDays,
  daysUntil,
  freezeAllowance,
  isPremiumNow,
  unconsumedMs,
} from '../subscription.utils';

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
export type RefundOutcome = 'refunded' | 'duplicate' | 'unknown_transaction';

@Injectable()
export class EntitlementService {
  private readonly logger = new Logger(EntitlementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /** Sandbox purchases are only accepted outside production. */
  isSandboxAllowed(): boolean {
    return this.config.get<string>('NODE_ENV') !== 'production';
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
    if (existing) return 'duplicate';

    await this.lockUser(tx, userId);
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, subscriptionTier: true, subscriptionExpires: true },
    });
    if (!user) return 'unknown_user';

    const { startDate, endDate } = await this.extendEntitlement(tx, user, product.days, product.tier, now);

    await tx.subscription.create({
      data: {
        userId,
        tier: product.tier,
        startDate,
        endDate,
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
    return 'granted';
  }

  /** Marks a pass REFUNDED and removes its unconsumed days from the entitlement. */
  async refundPurchase(
    tx: EntitlementTx,
    transactionId: string,
    now: Date = new Date(),
  ): Promise<RefundOutcome> {
    const found = await tx.subscription.findUnique({ where: { storeTransactionId: transactionId } });
    if (!found) return 'unknown_transaction';
    if (found.status === SubscriptionStatus.REFUNDED) return 'duplicate';

    await this.lockUser(tx, found.userId);
    // Re-read under the lock: a concurrent refund may have won the race.
    const row = await tx.subscription.findUnique({ where: { id: found.id } });
    if (!row || row.status === SubscriptionStatus.REFUNDED) return 'duplicate';

    await this.revokeRow(tx, row, SubscriptionStatus.REFUNDED, now);
    return 'refunded';
  }

  /**
   * Revokes the pass of a user it was transferred away from (RevenueCat TRANSFER)
   * when the purchase is not owned by a known user anymore.
   */
  async revokeTransferred(tx: EntitlementTx, row: Subscription, now: Date = new Date()): Promise<void> {
    await this.lockUser(tx, row.userId);
    const fresh = await tx.subscription.findUnique({ where: { id: row.id } });
    if (!fresh || fresh.status === SubscriptionStatus.REFUNDED || fresh.status === SubscriptionStatus.EXPIRED) return;
    await this.revokeRow(tx, fresh, SubscriptionStatus.EXPIRED, now);
  }

  /**
   * Makes `userId` own every given RevenueCat purchase: missing ones are granted, ones
   * owned by another user are moved (their unconsumed days go with them). Idempotent.
   */
  async reconcilePurchases(
    tx: EntitlementTx,
    userId: string,
    purchases: readonly RevenueCatPurchase[],
    now: Date = new Date(),
  ): Promise<{ granted: number; moved: number }> {
    let granted = 0;
    let moved = 0;

    for (const purchase of purchases) {
      if (purchase.environment === SubscriptionEnvironment.SANDBOX && !this.isSandboxAllowed()) {
        continue;
      }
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
      } else if (row.userId !== userId && row.status !== SubscriptionStatus.REFUNDED) {
        await this.moveRow(tx, row, userId, now);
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
      await this.lockUser(tx, userId);
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { subscriptionTier: true, subscriptionExpires: true },
      });
      const expires = user?.subscriptionExpires;
      if (!user || !expires || !isPremiumNow(user.subscriptionTier, expires, now)) {
        throw new ConflictException('You have no active Premium to pause');
      }

      const rows = await tx.subscription.findMany({ where: { userId } });
      if (rows.some((r) => r.isFrozen)) {
        throw new ConflictException('Your Premium is already paused');
      }
      const allowance = freezeAllowance(rows);
      if (allowance.left <= 0) {
        throw new ConflictException('You have used all your pauses');
      }

      // The pass that holds the pause state: the latest one that still counts.
      const anchor = rows
        .filter((r) => r.status === SubscriptionStatus.ACTIVE)
        .sort((a, b) => b.endDate.getTime() - a.endDate.getTime())[0];
      if (!anchor) {
        throw new ConflictException('No Premium purchase found to pause');
      }

      await tx.subscription.update({
        where: { id: anchor.id },
        data: {
          isFrozen: true,
          frozenAt: now,
          freezeCount: { increment: 1 },
          remainingDays: Math.max(1, daysUntil(expires, now)),
          status: SubscriptionStatus.FROZEN,
        },
      });
      await tx.user.update({ where: { id: userId }, data: { subscriptionExpires: null } });
    });
  }

  async resume(userId: string, now: Date = new Date()): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUser(tx, userId);
      const frozen = await tx.subscription.findFirst({ where: { userId, isFrozen: true } });
      if (!frozen) {
        throw new ConflictException('Your Premium is not paused');
      }

      const expires = addDays(now, frozen.remainingDays);
      await tx.subscription.update({
        where: { id: frozen.id },
        data: {
          isFrozen: false,
          frozenAt: null,
          status: SubscriptionStatus.ACTIVE,
          endDate: expires,
        },
      });
      await tx.user.update({ where: { id: userId }, data: { subscriptionExpires: expires } });
    });
  }

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  private async lockUser(tx: EntitlementTx, userId: string): Promise<void> {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
  }

  /**
   * Adds `days` to the user's entitlement (stacking) and returns the period the new pass
   * covers. A paused subscription is resumed first: its saved days are part of the base.
   */
  private async extendEntitlement(
    tx: EntitlementTx,
    user: { id: string; subscriptionTier: SubscriptionTier; subscriptionExpires: Date | null },
    days: number,
    tier: SubscriptionTier,
    now: Date,
  ): Promise<{ startDate: Date; endDate: Date }> {
    const frozen = await tx.subscription.findFirst({ where: { userId: user.id, isFrozen: true } });

    let base: Date;
    if (frozen) {
      base = addDays(now, frozen.remainingDays);
      await tx.subscription.update({
        where: { id: frozen.id },
        data: { isFrozen: false, frozenAt: null, status: SubscriptionStatus.ACTIVE, endDate: base },
      });
    } else if (isPremiumNow(user.subscriptionTier, user.subscriptionExpires, now)) {
      base = user.subscriptionExpires as Date;
    } else {
      base = now;
    }

    const endDate = addDays(base, days);
    await tx.user.update({
      where: { id: user.id },
      data: { subscriptionTier: tier, subscriptionExpires: endDate },
    });
    return { startDate: base, endDate };
  }

  /** Sets `status` on a pass and takes its unconsumed days out of the user's entitlement. */
  private async revokeRow(
    tx: EntitlementTx,
    row: Subscription,
    status: SubscriptionStatus,
    now: Date,
  ): Promise<void> {
    await this.removeEntitlement(tx, row, now);
    await tx.subscription.update({
      where: { id: row.id },
      data: { status, isFrozen: false, frozenAt: null },
    });
  }

  /** Moves a pass to another user together with its unconsumed days. */
  private async moveRow(tx: EntitlementTx, row: Subscription, toUserId: string, now: Date): Promise<void> {
    const remainingMs = this.remainingMsOf(row, now);
    await this.lockUser(tx, row.userId);
    await this.removeEntitlement(tx, row, now);

    await this.lockUser(tx, toUserId);
    const target = await tx.user.findUnique({
      where: { id: toUserId },
      select: { id: true, subscriptionTier: true, subscriptionExpires: true },
    });
    if (!target) {
      this.logger.warn(`Transfer target ${toUserId} not found; pass ${row.id} is revoked`);
      await tx.subscription.update({
        where: { id: row.id },
        data: { status: SubscriptionStatus.EXPIRED, isFrozen: false, frozenAt: null },
      });
      return;
    }

    const days = remainingMs / DAY_MS;
    const { startDate, endDate } = await this.extendEntitlement(tx, target, days, row.tier, now);
    await tx.subscription.update({
      where: { id: row.id },
      data: {
        userId: toUserId,
        startDate,
        endDate,
        isFrozen: false,
        frozenAt: null,
        status: SubscriptionStatus.ACTIVE,
      },
    });
  }

  private remainingMsOf(row: Subscription, now: Date): number {
    if (row.status === SubscriptionStatus.REFUNDED || row.status === SubscriptionStatus.EXPIRED) return 0;
    return unconsumedMs(row, row.isFrozen && row.frozenAt ? row.frozenAt : now);
  }

  /**
   * Removes the unconsumed part of `row` from its user's entitlement. Handles an active
   * subscription (shortens the expiry) and a paused one (shortens the saved days, moving
   * the pause state to another pass when `row` itself is the anchor).
   */
  private async removeEntitlement(tx: EntitlementTx, row: Subscription, now: Date): Promise<void> {
    const userId = row.userId;
    const frozen = await tx.subscription.findFirst({ where: { userId, isFrozen: true } });

    if (frozen) {
      const reference = frozen.frozenAt ?? now;
      const removeDays = Math.ceil(this.remainingMsOf(row, reference) / DAY_MS);
      const bank = frozen.remainingDays - removeDays;

      if (frozen.id === row.id) {
        await tx.subscription.update({
          where: { id: row.id },
          data: { isFrozen: false, frozenAt: null, remainingDays: 0 },
        });
        const other =
          bank > 0
            ? await tx.subscription.findFirst({
                where: {
                  userId,
                  id: { not: row.id },
                  status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.FROZEN] },
                },
                orderBy: { endDate: 'desc' },
              })
            : null;
        if (other) {
          await tx.subscription.update({
            where: { id: other.id },
            data: { isFrozen: true, frozenAt: frozen.frozenAt, status: SubscriptionStatus.FROZEN, remainingDays: bank },
          });
        } else {
          await this.endEntitlement(tx, userId);
        }
      } else if (bank > 0) {
        await tx.subscription.update({ where: { id: frozen.id }, data: { remainingDays: bank } });
      } else {
        await tx.subscription.update({
          where: { id: frozen.id },
          data: { isFrozen: false, frozenAt: null, remainingDays: 0, status: SubscriptionStatus.EXPIRED },
        });
        await this.endEntitlement(tx, userId);
      }
      return;
    }

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { subscriptionTier: true, subscriptionExpires: true },
    });
    if (!user?.subscriptionExpires || !isPremiumNow(user.subscriptionTier, user.subscriptionExpires, now)) {
      return;
    }
    const newExpiry = new Date(user.subscriptionExpires.getTime() - this.remainingMsOf(row, now));
    if (newExpiry.getTime() <= now.getTime()) {
      await this.endEntitlement(tx, userId);
    } else {
      await tx.user.update({ where: { id: userId }, data: { subscriptionExpires: newExpiry } });
    }
  }

  private async endEntitlement(tx: EntitlementTx, userId: string): Promise<void> {
    await tx.user.update({
      where: { id: userId },
      data: { subscriptionTier: SubscriptionTier.FREE, subscriptionExpires: null },
    });
  }
}
