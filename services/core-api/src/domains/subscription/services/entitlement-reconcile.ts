/**
 * Restore / transfer of RevenueCat purchases (EntitlementService.reconcilePurchases).
 * The caller has already locked every user involved (lockPurchaseOwners); this file then takes
 * the advisory locks of not-yet-granted transactions in lock-id order (hashtext, then the key);
 * reconcileRows then reads every fact it needs in a few batched queries, decides everything in
 * memory (the pure fold in entitlement-reconcile-plan.ts) and writes the result set-based
 * (entitlement-reconcile-write.ts).
 * Must run inside prisma.$transaction.
 */

import { randomUUID } from 'node:crypto';
import type { Logger } from '@nestjs/common';
import type { Subscription } from '../../../../prisma/generated/prisma/client';
import type { EntitlementLocks } from './entitlement-locks';
import { grantedTransactionKey, pendingRefundKey } from './entitlement-markers';
import { foldReconcile } from './entitlement-reconcile-plan';
import type { ReconcileInput } from './entitlement-reconcile-plan';
import { writeReconcilePlan } from './entitlement-reconcile-write';
import { LIVE_STATUSES } from './entitlement.types';
import type { EntitlementTx } from './entitlement.types';
import type { RevenueCatPurchase } from './revenuecat.client';

export interface ReconcileDeps {
  locks: EntitlementLocks;
  logger: Logger;
}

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
 * Transactions without a ledger row may be granted: take their advisory locks up front in lock-id
 * order (hashtext, then the key), so two syncs can never wait on each other in a cycle, then check
 * that no grant to another user committed while we waited.
 */
export async function lockUngrantedTransactions(
  tx: EntitlementTx,
  locks: EntitlementLocks,
  purchases: readonly RevenueCatPurchase[]
): Promise<void> {
  const transactionIds = purchases.map((p) => p.transactionId);
  const granted = await ledgerTransactionIds(tx, transactionIds);
  const unknown = transactionIds.filter((id) => !granted.has(id));
  // One statement, in lock-id order (hashtext, then the key): that order prevents lock cycles.
  await locks.lockTransactions(tx, unknown);
  // We may have waited: a grant to another user can have committed meanwhile.
  await locks.assertOwnersLocked(
    tx,
    purchases.map((p) => p.transactionId)
  );
}

type ReconcileFacts = Pick<
  ReconcileInput,
  | 'rows'
  | 'targetExists'
  | 'refundedTransactions'
  | 'grantedTransactions'
  | 'newIds'
  | 'createdAtStart'
>;

const uniqueRows = (rows: readonly Subscription[]): Subscription[] => [
  ...new Map(rows.map((row) => [row.id, row])).values(),
];

/**
 * Reads what the fold needs, in a fixed number of queries. Must run AFTER the user locks and the
 * advisory locks: a refund marker or a grant committed before them is only seen if it is read now.
 * The ledger rows of transactions that were not in the ledger when the advisory locks were taken
 * cannot appear without those locks, and the owners' rows are locked, so nothing changes under us.
 */
async function loadFacts(
  tx: EntitlementTx,
  userId: string,
  purchases: readonly RevenueCatPurchase[]
): Promise<ReconcileFacts> {
  const transactionIds = [...new Set(purchases.map((p) => p.transactionId))];
  const purchased = await tx.subscription.findMany({
    where: { storeTransactionId: { in: transactionIds } },
  });
  const owners = [...new Set([userId, ...purchased.map((row) => row.userId)])];
  const live = await tx.subscription.findMany({
    where: { userId: { in: owners }, status: { in: LIVE_STATUSES } },
  });
  const known = new Set(purchased.map((row) => row.storeTransactionId));
  const ungranted = transactionIds.filter((id) => !known.has(id));
  const markerIds = await markerIdsOf(tx, ungranted);
  const target = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });

  const rows = uniqueRows([...purchased, ...live]);
  const newest = rows.reduce((max, row) => Math.max(max, row.createdAt.getTime()), 0);
  return {
    rows,
    targetExists: target !== null,
    refundedTransactions: new Set(ungranted.filter((id) => markerIds.has(pendingRefundKey(id)))),
    grantedTransactions: new Set(
      ungranted.filter((id) => markerIds.has(grantedTransactionKey(id)))
    ),
    newIds: ungranted.map(() => randomUUID()),
    // New rows are created strictly after every row we read and end at the current time, one
    // millisecond apart, so purchase order is the layout order (no ties left to the random id).
    createdAtStart: Math.max(Date.now() - (ungranted.length - 1), newest + 1),
  };
}

async function markerIdsOf(tx: EntitlementTx, transactionIds: readonly string[]) {
  if (transactionIds.length === 0) return new Set<string>();
  const keys = transactionIds.flatMap((id) => [pendingRefundKey(id), grantedTransactionKey(id)]);
  const found = await tx.paymentWebhookEvent.findMany({
    where: { id: { in: keys } },
    select: { id: true },
  });
  return new Set(found.map((event) => event.id));
}

/** Grants, moves or gives back every purchase to `userId`, in purchase order. */
export async function reconcileRows(
  tx: EntitlementTx,
  deps: ReconcileDeps,
  userId: string,
  purchases: readonly RevenueCatPurchase[],
  now: Date
): Promise<{ granted: number; moved: number }> {
  if (purchases.length === 0) return { granted: 0, moved: 0 };
  const facts = await loadFacts(tx, userId, purchases);
  const plan = foldReconcile({
    ...facts,
    userId,
    purchases,
    now,
    held: new Set(deps.locks.held(tx)),
  });
  plan.warnings.forEach((warning) => deps.logger.warn(warning));
  await writeReconcilePlan(tx, plan);
  return { granted: plan.granted, moved: plan.moved };
}
