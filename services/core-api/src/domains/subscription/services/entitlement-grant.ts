/**
 * Granting one purchased pass (EntitlementService.grantPurchase). Lock order: the user row first,
 * then the per-transaction advisory lock; the ledger row and the markers are only trusted after
 * both are held. Must run inside prisma.$transaction. The rules (decideGrant, newPassData,
 * planAppend) are pure and live in entitlement-plan.ts.
 */

import { getPremiumProduct } from '../subscription.products';
import type { PremiumProduct } from '../subscription.products';
import { loadLayout, writeRelay } from './entitlement-layout';
import type { EntitlementLocks } from './entitlement-locks';
import {
  createGrantedMarker,
  grantedTransactionKey,
  hasEvent,
  hasPendingRefundMarker,
} from './entitlement-markers';
import { decideGrant, newPassData, planAppend } from './entitlement-plan';
import type { GrantFacts } from './entitlement-plan';
import type { EntitlementTx, GrantOutcome, PurchaseInput } from './entitlement.types';

/** True when a ledger row already exists for the store transaction. */
export async function hasLedgerRow(tx: EntitlementTx, transactionId: string): Promise<boolean> {
  const row = await tx.subscription.findUnique({
    where: { storeTransactionId: transactionId },
    select: { id: true },
  });
  return row !== null;
}

/** Facts not looked up yet are neutral, so only the rules about the facts known so far apply. */
const NOT_LOOKED_UP: Omit<GrantFacts, 'product'> = {
  hasRow: false,
  userExists: true,
  pendingRefund: false,
  grantedMarker: false,
};

/** Grants a purchased pass, idempotent on the store transaction id. */
export async function grantPass(
  tx: EntitlementTx,
  locks: EntitlementLocks,
  userId: string,
  input: PurchaseInput,
  now: Date
): Promise<GrantOutcome> {
  const product = getPremiumProduct(input.productId);
  const known = { ...NOT_LOOKED_UP, product };
  if (!product) return decideGrant(known);

  const early = decideGrant({ ...known, hasRow: await hasLedgerRow(tx, input.transactionId) });
  if (early !== 'granted') return early;

  await locks.lockUsers(tx, [userId]);
  const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) return decideGrant({ ...known, userExists: false });

  // Serialise with a refund of the same transaction, then look again: the row or the marker
  // may have been committed while we waited.
  await locks.lockTransaction(tx, input.transactionId);
  const outcome = decideGrant({
    ...known,
    hasRow: await hasLedgerRow(tx, input.transactionId),
    // A refund arrived before we could attribute it to a user: never grant.
    pendingRefund: await hasPendingRefundMarker(tx, input.transactionId),
    grantedMarker: await hasEvent(tx, grantedTransactionKey(input.transactionId)),
  });
  if (outcome !== 'granted') return outcome;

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
  const layout = await loadLayout(tx, userId, now);
  const row = await tx.subscription.create({ data: newPassData(userId, product, input, now) });
  await writeRelay(tx, planAppend(layout, row, product, now));
}
