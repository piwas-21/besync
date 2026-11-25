/**
 * Subscription Service
 *
 * Read model for GET /subscription/me plus sync / pause / resume orchestration.
 * Entitlement writes live in EntitlementService.
 */

import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { SubscriptionStatus } from '../../../../prisma/generated/prisma/enums';
import { SubscriptionStatusDto } from '../dto/subscription-status.dto';
import { DEFAULT_DAILY_PICKS, PREMIUM_DAILY_PICKS } from '../../connection/services/discovery.service';
import { FREE_DAILY_LIMIT, PREMIUM_DAILY_LIMIT } from '../../connection/services/sync-signal.service';
import { daysUntil, freezeAllowance, isPremiumNow } from '../subscription.utils';
import { EntitlementService } from './entitlement.service';
import { RevenueCatClient } from './revenuecat.client';

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly entitlement: EntitlementService,
    private readonly revenueCat: RevenueCatClient,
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

    const frozenRow = rows.find((r) => r.isFrozen);
    const isFrozen = !!frozenRow;
    const isPremium = isPremiumNow(user.subscriptionTier, user.subscriptionExpires, now);
    const expiresAt = isPremium ? user.subscriptionExpires : null;

    let remainingDays: number | null = null;
    if (frozenRow) {
      remainingDays = frozenRow.remainingDays;
    } else if (isPremium && expiresAt) {
      remainingDays = daysUntil(expiresAt, now);
    }

    const current = rows.find((r) => r.status !== SubscriptionStatus.REFUNDED && r.status !== SubscriptionStatus.EXPIRED);

    return {
      isPremium,
      tier: isPremium || isFrozen ? user.subscriptionTier : 'FREE',
      expiresAt,
      store: isPremium || isFrozen ? (frozenRow ?? current)?.store ?? null : null,
      isFrozen,
      remainingDays,
      freezesLeft: freezeAllowance(rows).left,
      autoRenew: false,
      limits: {
        syncSignalsPerDay: isPremium ? PREMIUM_DAILY_LIMIT : FREE_DAILY_LIMIT,
        dailyPicks: isPremium ? PREMIUM_DAILY_PICKS : DEFAULT_DAILY_PICKS,
      },
    };
  }

  /**
   * Pulls the user's purchases from RevenueCat and grants any that are missing
   * (restore purchases / webhook lag). Without REVENUECAT_SECRET_API_KEY it only
   * returns the current status.
   */
  async sync(userId: string): Promise<SubscriptionStatusDto> {
    if (!this.revenueCat.isConfigured()) {
      this.logger.warn('REVENUECAT_SECRET_API_KEY is not set; sync returns the current status');
      return this.getStatus(userId);
    }

    const purchases = await this.revenueCat.getPurchases(userId);
    if (purchases.length > 0) {
      const result = await this.prisma.$transaction((tx) =>
        this.entitlement.reconcilePurchases(tx, userId, purchases),
      );
      if (result.granted > 0 || result.moved > 0) {
        this.logger.log(`Sync for user ${userId}: granted=${result.granted} moved=${result.moved}`);
      }
    }
    return this.getStatus(userId);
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
