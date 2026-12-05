/**
 * Subscription Service
 *
 * Read model for GET /subscription/me plus sync / pause / resume orchestration.
 * Entitlement writes live in EntitlementService.
 */

import { Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { SubscriptionStatus } from '../../../../prisma/generated/prisma/enums';
import { isProductionLike } from '../../identity/config/runtime-env';
import { SubscriptionStatusDto } from '../dto/subscription-status.dto';
import {
  DEFAULT_DAILY_PICKS,
  PREMIUM_DAILY_PICKS,
} from '../../connection/services/discovery.service';
import {
  FREE_DAILY_LIMIT,
  PREMIUM_DAILY_LIMIT,
} from '../../connection/services/sync-signal.service';
import {
  DAY_MS,
  daysUntil,
  freezeAllowance,
  isPremiumNow,
  passRemainingMs,
} from '../subscription.utils';
import { EntitlementService, PurchaseOwnerChangedError } from './entitlement.service';
import { RevenueCatClient, type RevenueCatPurchase } from './revenuecat.client';

const RESTORE_ATTEMPTS = 2;

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlement: EntitlementService,
    private readonly revenueCat: RevenueCatClient
  ) {}

  async getStatus(userId: string, now: Date = new Date()): Promise<SubscriptionStatusDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { subscriptionTier: true, subscriptionExpires: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const rows = await this.prisma.subscription.findMany({
      where: { userId },
      orderBy: { endDate: 'desc' },
    });
    const { used: pausesUsed } = await this.entitlement.pauseCount(this.prisma, userId, rows);

    const frozenRows = rows.filter((r) => r.isFrozen && r.status === SubscriptionStatus.FROZEN);
    const frozenRow = frozenRows[0];
    const isFrozen = frozenRows.length > 0;
    const isPremium =
      !isFrozen && isPremiumNow(user.subscriptionTier, user.subscriptionExpires, now);
    const expiresAt = isPremium ? user.subscriptionExpires : null;

    let remainingDays: number | null = null;
    if (isFrozen) {
      // Paused passes are laid out from frozenAt: their windows hold the saved time exactly.
      const savedMs = frozenRows.reduce((sum, r) => sum + passRemainingMs(r, now), 0);
      remainingDays = Math.ceil(savedMs / DAY_MS);
    } else if (isPremium && expiresAt) {
      remainingDays = daysUntil(expiresAt, now);
    }

    const current = rows.find(
      (r) => r.status !== SubscriptionStatus.REFUNDED && r.status !== SubscriptionStatus.EXPIRED
    );

    return {
      isPremium,
      tier: isPremium || isFrozen ? user.subscriptionTier : 'FREE',
      expiresAt,
      store: isPremium || isFrozen ? ((frozenRow ?? current)?.store ?? null) : null,
      isFrozen,
      remainingDays,
      freezesLeft: freezeAllowance(pausesUsed, rows).left,
      autoRenew: false,
      limits: {
        syncSignalsPerDay: isPremium ? PREMIUM_DAILY_LIMIT : FREE_DAILY_LIMIT,
        dailyPicks: isPremium ? PREMIUM_DAILY_PICKS : DEFAULT_DAILY_PICKS,
      },
    };
  }

  /**
   * Pulls the user's purchases from RevenueCat and grants any that are missing
   * (restore purchases / webhook lag). Without REVENUECAT_SECRET_API_KEY it answers 503 in
   * production-like mode (the app treats a stored "not premium" as a definite answer and could give
   * up a pending activation) and only returns the current status in development and test.
   */
  async sync(userId: string): Promise<SubscriptionStatusDto> {
    if (!this.revenueCat.isConfigured()) {
      if (isProductionLike(process.env.NODE_ENV)) {
        this.logger.error('REVENUECAT_SECRET_API_KEY is not set; sync cannot confirm purchases');
        throw new ServiceUnavailableException('Purchase sync is temporarily unavailable');
      }
      this.logger.warn('REVENUECAT_SECRET_API_KEY is not set; sync returns the current status');
      return this.getStatus(userId);
    }

    const purchases = await this.revenueCat.getPurchases(userId);
    if (purchases.length > 0) await this.restore(userId, purchases);
    return this.getStatus(userId);
  }

  /**
   * Applies the purchases. Two transient races are each retried once (the retry sees the other
   * writer's rows):
   * - a webhook grants the same purchase at the same moment (unique violation P2002): if it
   *   still collides it is a duplicate, so the current status is the answer;
   * - a transfer/refund changed a purchase while we waited for locks (PurchaseOwnerChangedError):
   *   if that repeats, the restore was NOT applied, so fail with the retryable 409.
   */
  private async restore(
    userId: string,
    purchases: RevenueCatPurchase[],
    attempt = 1
  ): Promise<void> {
    try {
      const result = await this.prisma.$transaction((tx) =>
        this.entitlement.reconcilePurchases(tx, userId, purchases)
      );
      if (result.granted > 0 || result.moved > 0) {
        this.logger.log(`Sync for user ${userId}: granted=${result.granted} moved=${result.moved}`);
      }
      return;
    } catch (error) {
      this.assertRetryable(userId, error, attempt);
    }
    if (attempt < RESTORE_ATTEMPTS) await this.restore(userId, purchases, attempt + 1);
  }

  /** Logs a transient race; rethrows anything the caller has to see. */
  private assertRetryable(userId: string, error: unknown, attempt: number): void {
    if (error instanceof PurchaseOwnerChangedError) {
      this.logger.warn(
        `Sync for user ${userId}: a purchase changed owner during the restore, attempt ${attempt}`
      );
      // restore not applied: the client must retry
      if (attempt >= RESTORE_ATTEMPTS) throw error;
      return;
    }
    if ((error as { code?: string }).code !== 'P2002') throw error;
    this.logger.log(
      `Sync for user ${userId} raced with a webhook (duplicate purchase), attempt ${attempt}`
    );
  }

  async pause(userId: string): Promise<SubscriptionStatusDto> {
    await this.entitlement.pause(userId);
    return this.getStatus(userId);
  }

  async resume(userId: string): Promise<SubscriptionStatusDto> {
    await this.entitlement.resume(userId);
    return this.getStatus(userId);
  }
}
