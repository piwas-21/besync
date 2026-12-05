/**
 * RevenueCat TRANSFER: purchases moved between app user ids. The users are re-read from
 * RevenueCat (outside any transaction), then our rows are made to match inside one.
 */

import { ServiceUnavailableException } from '@nestjs/common';
import { inSequence } from '../../../common/async/in-sequence';
import { mapWithConcurrency } from '../../../common/async/map-with-concurrency';
import { SubscriptionStatus } from '../../../../prisma/generated/prisma/enums';
import type { EntitlementService, EntitlementTx } from './entitlement.service';
import type { RevenueCatClient, RevenueCatPurchase } from './revenuecat.client';

/** RevenueCat reads in flight for one TRANSFER event. */
export const TRANSFER_FETCH_CONCURRENCY = 4;

/**
 * A sender's live pass is in no snapshot although the event names a receiver we read: the reads
 * may straddle the move, so who owns it is unknown. Nothing is written (the transaction and the
 * event-id claim roll back) and the 503 makes RevenueCat redeliver the event later.
 */
export class TransferOwnershipUncertainError extends ServiceUnavailableException {
  constructor(readonly transactionIds: readonly string[]) {
    super(`TRANSFER ownership unclear for ${transactionIds.length} purchase(s); retry later`);
  }
}

type Snapshots = ReadonlyMap<string, RevenueCatPurchase[]>;

export interface Transfer {
  fromIds: string[];
  toIds: string[];
  snapshots: Snapshots;
}

/**
 * What RevenueCat says each user owns now. Every sender is read before any receiver, so a move
 * that lands between the reads shows up at the receiver instead of vanishing from both sides.
 * A user named on both sides is read once, with the receivers.
 */
export async function fetchSnapshots(
  revenueCat: Pick<RevenueCatClient, 'getPurchases'>,
  fromIds: readonly string[],
  toIds: readonly string[]
): Promise<Snapshots> {
  const receivers = [...new Set(toIds)];
  const senders = [...new Set(fromIds)].filter((id) => !receivers.includes(id));
  const read = (ids: string[]) =>
    mapWithConcurrency(
      ids,
      TRANSFER_FETCH_CONCURRENCY,
      async (userId): Promise<[string, RevenueCatPurchase[]]> => [
        userId,
        await revenueCat.getPurchases(userId),
      ]
    );
  const senderEntries = await read(senders);
  const receiverEntries = await read(receivers);
  return new Map([...senderEntries, ...receiverEntries]);
}

/**
 * The receiving users own the purchases; a sending user loses the passes that left without a
 * known new owner. Locks first, then grants, then revocations, one statement at a time.
 */
export async function applyTransfer(
  tx: EntitlementTx,
  entitlement: EntitlementService,
  transfer: Transfer
): Promise<void> {
  await lockTransferParties(tx, entitlement, transfer);
  await grantToReceivers(tx, entitlement, transfer);
  await revokeFromSenders(tx, entitlement, transfer);
}

/**
 * Takes every transfer lock, user locks first: senders, receivers and current owners of the
 * purchases in one sorted call, then the receivers' purchases (not the senders') in one
 * lock-id statement. A receiver we do not know is skipped later; its purchases may still be
 * locked here, which is harmless and rare.
 */
async function lockTransferParties(
  tx: EntitlementTx,
  entitlement: EntitlementService,
  { fromIds, toIds, snapshots }: Transfer
): Promise<void> {
  const transactionIds = [...snapshots.values()].flatMap((purchases) =>
    purchases.map((p) => p.transactionId)
  );
  await entitlement.lockPurchaseOwners(tx, [...fromIds, ...toIds], transactionIds);
  await entitlement.lockUngrantedPurchases(
    tx,
    toIds.flatMap((id) => snapshots.get(id) ?? [])
  );
}

/** Receivers we know get their purchases, one after the other on the transaction. */
async function grantToReceivers(
  tx: EntitlementTx,
  entitlement: EntitlementService,
  { toIds, snapshots }: Transfer
): Promise<void> {
  if (toIds.length === 0) return;
  const users = await tx.user.findMany({ where: { id: { in: toIds } }, select: { id: true } });
  const known = new Set(users.map((user) => user.id));
  await inSequence(
    toIds.filter((id) => known.has(id)),
    (userId) => entitlement.reconcilePurchases(tx, userId, snapshots.get(userId) ?? [])
  );
}

/**
 * Senders lose the live passes that neither they kept nor a receiver owns, but only when no
 * receiver was read; otherwise such a pass makes the event fail and retry (see the error above).
 */
async function revokeFromSenders(
  tx: EntitlementTx,
  entitlement: EntitlementService,
  { fromIds, toIds, snapshots }: Transfer
): Promise<void> {
  if (fromIds.length === 0) return;
  const ownedByReceivers = new Set(
    toIds.flatMap((id) => (snapshots.get(id) ?? []).map((p) => p.transactionId))
  );
  const rows = await tx.subscription.findMany({
    where: {
      userId: { in: fromIds },
      status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.FROZEN] },
    },
  });
  // Sender by sender, as the event lists them
  const lost = [...new Set(fromIds)].flatMap((userId) => {
    const keep = new Set((snapshots.get(userId) ?? []).map((p) => p.transactionId));
    return rows.filter(
      (row) =>
        row.userId === userId &&
        !keep.has(row.storeTransactionId) &&
        !ownedByReceivers.has(row.storeTransactionId)
    );
  });
  // With a receiver we read, a pass in no snapshot means the reads may straddle the move:
  // keep it and let RevenueCat redeliver. Without one, it left to someone we do not track.
  if (lost.length > 0 && toIds.length > 0) {
    throw new TransferOwnershipUncertainError(lost.map((row) => row.storeTransactionId));
  }
  await inSequence(lost, (row) => entitlement.revokeTransferred(tx, row));
}
