/**
 * Premium products sold through the stores (RevenueCat).
 *
 * MVP sells NON-RENEWING passes only (no auto-renewal, by product principle).
 * Product ids must match the ids configured in App Store Connect / Google Play
 * and in the RevenueCat dashboard.
 */

import { SubscriptionTier } from '../../../prisma/generated/prisma/enums';

export interface PremiumProduct {
  productId: string;
  tier: SubscriptionTier;
  days: number;
}

export const PREMIUM_PRODUCTS: Readonly<Record<string, PremiumProduct>> = {
  premium_1m: { productId: 'premium_1m', tier: SubscriptionTier.MONTHLY, days: 30 },
  premium_3m: { productId: 'premium_3m', tier: SubscriptionTier.QUARTERLY, days: 90 },
};

/**
 * Looks up a product. Google Play may report `product:base_plan`, so only the
 * part before ':' is used.
 */
export function getPremiumProduct(productId: string | null | undefined): PremiumProduct | null {
  if (!productId) return null;
  const key = productId.split(':')[0] ?? '';
  return Object.prototype.hasOwnProperty.call(PREMIUM_PRODUCTS, key)
    ? (PREMIUM_PRODUCTS[key] ?? null)
    : null;
}
