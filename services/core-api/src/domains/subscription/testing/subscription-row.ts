/**
 * Test helper: a complete ledger row (every column), for the pure planners. Not a spec.
 */

import type { Subscription } from '../../../../prisma/generated/prisma/client';
import {
  SubscriptionEnvironment,
  SubscriptionStatus,
  SubscriptionStore,
  SubscriptionTier,
} from '../../../../prisma/generated/prisma/enums';
import { DAY_MS } from '../subscription.utils';

export const T0 = new Date('2026-01-01T00:00:00.000Z');

/** A 30-day ACTIVE pass of `user` whose window is `[start, start + remDays]` (default: from T0). */
export function subscriptionRow(
  id: string,
  userId: string,
  overrides: Partial<Subscription> = {},
  remDays = 30
): Subscription {
  const startDate = overrides.startDate ?? T0;
  return {
    id,
    userId,
    tier: SubscriptionTier.MONTHLY,
    startDate,
    endDate: new Date(startDate.getTime() + remDays * DAY_MS),
    autoRenewalEnabled: false,
    totalDays: 30,
    usedDays: 0,
    remainingDays: remDays,
    isFrozen: false,
    frozenAt: null,
    freezeCount: 0,
    maxFreezes: 5,
    store: SubscriptionStore.APP_STORE,
    productId: 'premium_1m',
    storeTransactionId: `tx-${id}`,
    environment: SubscriptionEnvironment.PRODUCTION,
    status: SubscriptionStatus.ACTIVE,
    amount: null,
    currency: 'EUR',
    createdAt: new Date(Date.UTC(2025, 11, 1, 0, 0, 0) + Number(id.replace(/\D/g, '') || 0) * 1000),
    updatedAt: T0,
    ...overrides,
  };
}
