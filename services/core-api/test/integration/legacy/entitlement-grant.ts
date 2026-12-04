/*
 * TEST-ONLY COPY of the one-at-a-time implementation as of commit 3af8dbd (before the reconcile was
 * rewritten as a planned batch). Only the import paths differ. reconcile-equivalence.int-spec.ts
 * runs it next to the real code on the same data to prove both leave the same ledger behind.
 * Do not import it from src/ and do not "fix" it: it is the reference.
 */
/**
 * Granting one purchased pass (EntitlementService.grantPurchase). Lock order: the user row first,
 * then the per-transaction advisory lock; the ledger row and the markers are only trusted after
 * both are held. Must run inside prisma.$transaction.
 */

import { SubscriptionStatus } from '../../../prisma/generated/prisma/enums';
import {
  getPremiumProduct,
  type PremiumProduct,
} from '../../../src/domains/subscription/subscription.products';
import { DAY_MS } from '../../../src/domains/subscription/subscription.utils';
import { loadLayout, relay } from './entitlement-layout';
import type { EntitlementLocks } from '../../../src/domains/subscription/services/entitlement-locks';
import {
  createGrantedMarker,
  grantedTransactionKey,
  hasEvent,
  hasPendingRefundMarker,
} from '../../../src/domains/subscription/services/entitlement-markers';
import type {
  EntitlementTx,
  GrantOutcome,
  PurchaseInput,
} from '../../../src/domains/subscription/services/entitlement.types';

/** True when a ledger row already exists for the store transaction. */
export async function hasLedgerRow(tx: EntitlementTx, transactionId: string): Promise<boolean> {
  const row = await tx.subscription.findUnique({
    where: { storeTransactionId: transactionId },
    select: { id: true },
  });
  return row !== null;
}

/** Currency is stored only when it is a 3-letter code (upper-cased). */
function currencyData(currency: string | null | undefined): { currency?: string } {
  return currency?.length === 3 ? { currency: currency.toUpperCase() } : {};
}

/** Grants a purchased pass, idempotent on the store transaction id. */
export async function grantPass(
  tx: EntitlementTx,
  locks: EntitlementLocks,
  userId: string,
  input: PurchaseInput,
  now: Date
): Promise<GrantOutcome> {
  const product = getPremiumProduct(input.productId);
  if (!product) return 'unknown_product';

  // Also true for a refund that arrived first (zero-day REFUNDED row): never granted.
  if (await hasLedgerRow(tx, input.transactionId)) return 'duplicate';

  await locks.lockUsers(tx, [userId]);
  const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) return 'unknown_user';

  // Serialise with a refund of the same transaction, then look again: the row or the marker
  // may have been committed while we waited.
  await locks.lockTransaction(tx, input.transactionId);
  if (await hasLedgerRow(tx, input.transactionId)) return 'duplicate';
  // A refund arrived before we could attribute it to a user: never grant.
  if (await hasPendingRefundMarker(tx, input.transactionId)) return 'refunded';
  // Granted before (even if that account and its rows are gone by now): never grant twice.
  if (await hasEvent(tx, grantedTransactionKey(input.transactionId))) return 'duplicate';

  // The marker is written in this transaction, under the advisory lock: at most one grant ever.
  await createGrantedMarker(tx, input.transactionId, userId);
  await appendPass(tx, userId, product, input, now);
  return 'granted';
}

/** Creates the pass row and lays it after the user's live passes (a paused user stays paused). */
async function appendPass(
  tx: EntitlementTx,
  userId: string,
  product: PremiumProduct,
  input: PurchaseInput,
  now: Date
): Promise<void> {
  // A paused user stays paused: the new pass joins the saved time and resumes with it.
  const layout = await loadLayout(tx, userId, now);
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
      ...currencyData(input.currency),
    },
  });
  await relay(
    tx,
    userId,
    [...layout.passes, { row, remMs: product.days * DAY_MS }],
    layout.frozenAt,
    now
  );
}
