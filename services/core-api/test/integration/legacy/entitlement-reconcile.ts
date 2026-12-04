/*
 * TEST-ONLY COPY of the one-at-a-time implementation as of commit 3af8dbd (before the reconcile was
 * rewritten as a planned batch). Only the import paths differ. reconcile-equivalence.int-spec.ts
 * runs it next to the real code on the same data to prove both leave the same ledger behind.
 * Do not import it from src/ and do not "fix" it: it is the reference.
 */
/**
 * Restore / transfer of RevenueCat purchases (EntitlementService.reconcilePurchases).
 * The caller has already locked every user involved (lockPurchaseOwners); this file then takes
 * the advisory locks of not-yet-granted transactions in sorted order and walks the purchases.
 * Must run inside prisma.$transaction.
 */

import type { Logger } from '@nestjs/common';
import type { Subscription } from '../../../prisma/generated/prisma/client';
import { SubscriptionStatus } from '../../../prisma/generated/prisma/enums';
import { passRemainingMs } from '../../../src/domains/subscription/subscription.utils';
import { attachRow, detachRow } from './entitlement-layout';
import type { EntitlementLocks } from '../../../src/domains/subscription/services/entitlement-locks';
import { PurchaseOwnerChangedError } from '../../../src/domains/subscription/services/entitlement.types';
import type {
  EntitlementTx,
  GrantOutcome,
  PurchaseInput,
} from '../../../src/domains/subscription/services/entitlement.types';
import type { RevenueCatPurchase } from '../../../src/domains/subscription/services/revenuecat.client';

export interface ReconcileDeps {
  locks: EntitlementLocks;
  logger: Logger;
  grant: (
    tx: EntitlementTx,
    userId: string,
    input: PurchaseInput,
    now: Date
  ) => Promise<GrantOutcome>;
}

type RowResult = 'granted' | 'moved' | 'none';

/** Store transaction ids among `transactionIds` that already have a ledger row (one query). */
export async function ledgerTransactionIds(
  tx: EntitlementTx,
  transactionIds: readonly string[]
): Promise<Set<string>> {
  if (transactionIds.length === 0) return new Set();
  const rows = await tx.subscription.findMany({
    where: { storeTransactionId: { in: [...new Set(transactionIds)] } },
    select: { storeTransactionId: true },
  });
  return new Set(rows.map((row) => row.storeTransactionId));
}

/**
 * Transactions without a ledger row may be granted: take their advisory locks up front in sorted
 * transaction-id order (two syncs can then never wait on each other in a cycle), then check that
 * no grant to another user committed while we waited.
 */
export async function lockUngrantedTransactions(
  tx: EntitlementTx,
  locks: EntitlementLocks,
  purchases: readonly RevenueCatPurchase[]
): Promise<void> {
  const transactionIds = purchases.map((p) => p.transactionId);
  const granted = await ledgerTransactionIds(tx, transactionIds);
  const unknown = transactionIds.filter((id) => !granted.has(id));
  // One statement, in sorted key order: that order is what prevents lock cycles.
  await locks.lockTransactions(tx, unknown);
  // We may have waited: a grant to another user can have committed meanwhile.
  await locks.assertOwnersLocked(
    tx,
    purchases.map((p) => p.transactionId)
  );
}

/** Grants, moves or gives back every purchase to `userId`, in purchase order. */
export async function reconcileRows(
  tx: EntitlementTx,
  deps: ReconcileDeps,
  userId: string,
  purchases: readonly RevenueCatPurchase[],
  now: Date
): Promise<{ granted: number; moved: number }> {
  let granted = 0;
  let moved = 0;
  // Stack restored passes in the order they were bought (stable for equal times).
  const inPurchaseOrder = [...purchases].sort(
    (a, b) => a.purchasedAt.getTime() - b.purchasedAt.getTime()
  );
  // One at a time by design: each grant or move reads the layout the previous one wrote.
  for (const purchase of inPurchaseOrder) {
    const result = await reconcileOne(tx, deps, userId, purchase, now);
    if (result === 'granted') granted += 1;
    if (result === 'moved') moved += 1;
  }
  return { granted, moved };
}

async function reconcileOne(
  tx: EntitlementTx,
  deps: ReconcileDeps,
  userId: string,
  purchase: RevenueCatPurchase,
  now: Date
): Promise<RowResult> {
  const row = await tx.subscription.findUnique({
    where: { storeTransactionId: purchase.transactionId },
  });

  if (!row) {
    const outcome = await deps.grant(
      tx,
      userId,
      {
        transactionId: purchase.transactionId,
        productId: purchase.productId,
        store: purchase.store,
        environment: purchase.environment,
      },
      now
    );
    return outcome === 'granted' ? 'granted' : 'none';
  }
  if (row.status === SubscriptionStatus.REFUNDED) return 'none';
  if (row.userId !== userId) {
    if (!deps.locks.held(tx).has(row.userId)) throw new PurchaseOwnerChangedError();
    await moveRow(tx, deps, row, userId, now);
    return 'moved';
  }
  if (row.status === SubscriptionStatus.EXPIRED && passRemainingMs(row, now) > 0) {
    // Revoked by a transfer, now reclaimed by the same user: give the banked time back.
    if (!deps.locks.held(tx).has(row.userId)) throw new PurchaseOwnerChangedError();
    await attachRow(tx, row, userId, passRemainingMs(row, now), now);
    return 'moved';
  }
  return 'none';
}

/**
 * Moves a pass to another user together with the time it has left.
 * Precondition: the caller already holds the locks of both users (lockPurchaseOwners).
 */
async function moveRow(
  tx: EntitlementTx,
  deps: ReconcileDeps,
  row: Subscription,
  toUserId: string,
  now: Date
): Promise<void> {
  const fresh = await tx.subscription.findUnique({ where: { id: row.id } });
  if (!fresh || fresh.userId === toUserId || fresh.status === SubscriptionStatus.REFUNDED) return;
  if (fresh.userId !== row.userId || !deps.locks.held(tx).has(fresh.userId))
    throw new PurchaseOwnerChangedError();

  // Measured on the sender's own layout (from frozenAt when the sender is paused).
  const remMs = await detachRow(tx, fresh, SubscriptionStatus.EXPIRED, now);

  const target = await tx.user.findUnique({ where: { id: toUserId }, select: { id: true } });
  if (!target) {
    deps.logger.warn(`Transfer target ${toUserId} not found; pass ${fresh.id} stays revoked`);
    return;
  }
  const detached = await tx.subscription.findUnique({ where: { id: fresh.id } });
  await attachRow(tx, detached!, toUserId, remMs, now);
}
