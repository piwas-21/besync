/**
 * RevenueCat REST client (v1 subscribers API), used by POST /subscription/sync and to
 * reconcile TRANSFER webhooks. Uses the global fetch; the secret API key comes from
 * REVENUECAT_SECRET_API_KEY. When the key is unset the client reports isConfigured() = false
 * and callers must not call out.
 */

import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  SubscriptionEnvironment,
  SubscriptionStore,
} from '../../../../prisma/generated/prisma/enums';
import { getPremiumProduct } from '../subscription.products';

const REVENUECAT_API_BASE = 'https://api.revenuecat.com/v1';
const REQUEST_TIMEOUT_MS = 8000;

/** A non-renewing purchase known to RevenueCat, normalised for our DB. */
export interface RevenueCatPurchase {
  productId: string;
  transactionId: string;
  store: SubscriptionStore;
  environment: SubscriptionEnvironment;
  purchasedAt: Date;
}

/** Maps RevenueCat store names (webhook upper case, REST lower case) to ours. */
export function mapStore(store: unknown): SubscriptionStore | null {
  if (typeof store !== 'string') return null;
  switch (store.toUpperCase()) {
    case 'APP_STORE':
    case 'MAC_APP_STORE':
      return SubscriptionStore.APP_STORE;
    case 'PLAY_STORE':
      return SubscriptionStore.PLAY_STORE;
    default:
      return null;
  }
}

@Injectable()
export class RevenueCatClient {
  private readonly logger = new Logger(RevenueCatClient.name);

  constructor(private readonly config: ConfigService) {}

  isConfigured(): boolean {
    return !!this.config.get<string>('REVENUECAT_SECRET_API_KEY');
  }

  /**
   * Fetches the user's non-renewing purchases of known premium products.
   * A 404 (RevenueCat does not know the user) yields []. Any other failure throws 502
   * so callers (and RevenueCat webhook retries) can try again later.
   */
  async getPurchases(appUserId: string): Promise<RevenueCatPurchase[]> {
    const apiKey = this.config.get<string>('REVENUECAT_SECRET_API_KEY');
    if (!apiKey) {
      throw new BadGatewayException('RevenueCat is not configured');
    }

    let response: Response;
    try {
      response = await fetch(
        `${REVENUECAT_API_BASE}/subscribers/${encodeURIComponent(appUserId)}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        }
      );
    } catch (error) {
      this.logger.error(`RevenueCat request failed: ${(error as Error).message}`);
      throw new BadGatewayException('Could not reach the payment provider');
    }

    if (response.status === 404) return [];
    if (!response.ok) {
      this.logger.error(`RevenueCat responded with HTTP ${response.status}`);
      throw new BadGatewayException('Payment provider returned an error');
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new BadGatewayException('Payment provider returned an invalid response');
    }
    return this.parsePurchases(body);
  }

  private parsePurchases(body: unknown): RevenueCatPurchase[] {
    const nonSubscriptions = (body as { subscriber?: { non_subscriptions?: unknown } } | null)
      ?.subscriber?.non_subscriptions;
    if (!nonSubscriptions || typeof nonSubscriptions !== 'object') return [];

    const purchases: RevenueCatPurchase[] = [];
    for (const [productId, entries] of Object.entries(nonSubscriptions)) {
      if (!getPremiumProduct(productId) || !Array.isArray(entries)) continue;
      for (const entry of entries) {
        const store = mapStore(entry?.store);
        // Must be the same key the webhook uses (its transaction_id = the store transaction id).
        // Never fall back to RevenueCat's own purchase id: it would duplicate a webhook grant.
        const transactionId = entry?.store_transaction_id;
        const purchasedAt = new Date(entry?.purchase_date);
        if (typeof transactionId !== 'string' || !transactionId) {
          this.logger.warn(
            `Skipping RevenueCat purchase ${String(entry?.id)} of ${productId}: no store_transaction_id`
          );
          continue;
        }
        if (!store || Number.isNaN(purchasedAt.getTime())) {
          this.logger.warn(`Skipping unusable RevenueCat purchase for product ${productId}`);
          continue;
        }
        purchases.push({
          productId,
          transactionId,
          store,
          environment: entry.is_sandbox
            ? SubscriptionEnvironment.SANDBOX
            : SubscriptionEnvironment.PRODUCTION,
          purchasedAt,
        });
      }
    }
    return purchases;
  }
}
