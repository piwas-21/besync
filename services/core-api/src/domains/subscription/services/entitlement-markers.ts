/**
 * Permanent markers the entitlement ledger keeps in payment_webhook_events: the per-user pause
 * log, "this store transaction was granted" and "refunded before we knew the purchase".
 * Every function that takes `tx` must be called inside prisma.$transaction.
 */

import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { SubscriptionStatus } from '../../../../prisma/generated/prisma/enums';
import { getPremiumProduct } from '../subscription.products';
import type { EntitlementTx, PurchaseInput, RefundOutcome } from './entitlement.types';

const PENDING_REFUND_EVENT_TYPE = 'PENDING_REFUND';
const GRANTED_TXN_EVENT_TYPE = 'STORE_TRANSACTION';
export const PAUSE_EVENT_TYPE = 'PREMIUM_PAUSE';

/** payment_webhook_events id of a user's n-th Flex Premium pause (n starts at 1). */
export function pauseLogKey(userId: string, n: number): string {
  return `pause:${userId}:${n}`;
}

/** payment_webhook_events id of the "refunded before known" marker for a store transaction. */
export function pendingRefundKey(transactionId: string): string {
  const key = `refund:${transactionId}`;
  return key.length <= 128
    ? key
    : `refundh:${createHash('sha256').update(transactionId).digest('hex')}`;
}

/** payment_webhook_events id of the permanent "this store transaction was granted" marker. */
export function grantedTransactionKey(transactionId: string): string {
  const key = `txn:${transactionId}`;
  return key.length <= 128
    ? key
    : `txnh:${createHash('sha256').update(transactionId).digest('hex')}`;
}

export async function hasEvent(
  tx: Pick<PrismaService, 'paymentWebhookEvent'>,
  id: string
): Promise<boolean> {
  const found = await tx.paymentWebhookEvent.findUnique({ where: { id }, select: { id: true } });
  return !!found;
}

export function hasPendingRefundMarker(tx: EntitlementTx, transactionId: string): Promise<boolean> {
  return hasEvent(tx, pendingRefundKey(transactionId));
}

/** The permanent "granted" marker of a store transaction, as a payment_webhook_events row. */
export function grantedMarkerData(transactionId: string, userId: string) {
  return {
    id: grantedTransactionKey(transactionId),
    type: GRANTED_TXN_EVENT_TYPE,
    appUserId: userId,
  };
}

/** Writes the permanent "granted" marker of a store transaction (at most one grant, ever). */
export async function createGrantedMarker(
  tx: EntitlementTx,
  transactionId: string,
  userId: string
): Promise<void> {
  await tx.paymentWebhookEvent.create({ data: grantedMarkerData(transactionId, userId) });
}

/** Stores a refund that arrived before its purchase, so the purchase is never granted. */
export async function recordPendingRefund(
  tx: EntitlementTx,
  userId: string,
  input: PurchaseInput,
  now: Date,
  logger: Logger
): Promise<RefundOutcome> {
  const product = getPremiumProduct(input.productId);
  if (!product) return 'unknown_transaction';
  // The transaction counts as consumed for good, even if this row goes away with the account.
  if (!(await hasEvent(tx, grantedTransactionKey(input.transactionId)))) {
    await createGrantedMarker(tx, input.transactionId, userId);
  }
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
  logger.warn(`Refund for ${input.transactionId} arrived before its purchase; recorded as pending`);
  return 'recorded_pending';
}

/**
 * Stores a refund we cannot attribute to a user (anonymous or unknown app_user_id), keyed by the
 * store transaction id, so a later alias / webhook grant / /sync restore of it is never applied.
 */
export async function recordRefundMarker(
  tx: EntitlementTx,
  transactionId: string,
  appUserId: string | null,
  logger: Logger
): Promise<RefundOutcome> {
  if (await hasPendingRefundMarker(tx, transactionId)) return 'duplicate';
  await tx.paymentWebhookEvent.create({
    data: {
      id: pendingRefundKey(transactionId),
      type: PENDING_REFUND_EVENT_TYPE,
      appUserId: appUserId ? appUserId.slice(0, 255) : null,
    },
  });
  logger.warn(`Refund for ${transactionId} could not be attributed to a user; recorded as pending`);
  return 'recorded_pending';
}
