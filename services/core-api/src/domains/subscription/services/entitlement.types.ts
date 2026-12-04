/**
 * Shared types of the entitlement ledger (see entitlement.service.ts for the model).
 */

import { ConflictException } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import type { Subscription } from '../../../../prisma/generated/prisma/client';
import {
  SubscriptionEnvironment,
  SubscriptionStatus,
  SubscriptionStore,
} from '../../../../prisma/generated/prisma/enums';

export type EntitlementTx = Pick<
  PrismaService,
  'user' | 'subscription' | 'paymentWebhookEvent' | '$queryRaw' | '$executeRaw'
>;

export interface PurchaseInput {
  transactionId: string;
  productId: string;
  store: SubscriptionStore;
  environment: SubscriptionEnvironment;
  amount?: number | null;
  currency?: string | null;
}

/** A refund that arrived before its purchase: attributed to a user, or only known by app_user_id. */
export type PendingRefund =
  { userId: string; input: PurchaseInput } | { userId: null; appUserId: string | null };

/**
 * Thrown when a purchase changed owner (or appeared) while we waited for locks, or when taking a
 * lock now would break the global lock order; nothing was written and the caller retries.
 */
export class PurchaseOwnerChangedError extends ConflictException {
  constructor() {
    super('Purchase changed concurrently; retry');
  }
}

export type GrantOutcome =
  'granted' | 'duplicate' | 'refunded' | 'unknown_product' | 'unknown_user';
export type RefundOutcome = 'refunded' | 'duplicate' | 'recorded_pending' | 'unknown_transaction';

export interface Pass {
  row: Subscription;
  remMs: number;
}

export interface Layout {
  /** The user's passes are paused; windows are measured from this moment. */
  frozenAt: Date | null;
  passes: Pass[];
}

export const LIVE_STATUSES: SubscriptionStatus[] = [
  SubscriptionStatus.ACTIVE,
  SubscriptionStatus.FROZEN,
];
