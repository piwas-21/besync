/**
 * Lock bookkeeping of the entitlement ledger, per Prisma transaction.
 * User rows are locked (FOR UPDATE) in globally sorted id order; the per-store-transaction
 * advisory lock is taken after them. See the model in entitlement.service.ts.
 */

import { pendingRefundKey } from './entitlement-markers';
import { EntitlementTx, PurchaseOwnerChangedError } from './entitlement.types';

/** Plain code-unit order, the same order the `other > id` check in lockUsers relies on. */
export function compareIds(a: string, b: string): number {
  return Number(a > b) - Number(a < b);
}

export class EntitlementLocks {
  private readonly heldLocks = new WeakMap<object, Set<string>>();
  private readonly heldAdvisory = new WeakMap<object, Set<string>>();

  /** The user ids whose row lock `tx` holds. */
  held(tx: EntitlementTx): Set<string> {
    let set = this.heldLocks.get(tx);
    if (!set) {
      set = new Set();
      this.heldLocks.set(tx, set);
    }
    return set;
  }

  /**
   * Locks user rows (FOR UPDATE) in sorted id order. Users this transaction already holds are
   * skipped; a user LOWER than one already held cannot be locked without breaking the global
   * order (deadlock risk), so that fails with a retryable 409 instead.
   */
  async lockUsers(tx: EntitlementTx, userIds: readonly string[]): Promise<void> {
    const held = this.held(tx);
    // One at a time by design: ascending id order is the global lock order that prevents deadlocks.
    for (const id of [...new Set(userIds)].sort(compareIds)) {
      if (held.has(id)) continue;
      for (const other of held) {
        if (other > id) throw new PurchaseOwnerChangedError();
      }
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${id}::uuid FOR UPDATE`;
      held.add(id);
    }
  }

  /**
   * Transaction-scoped advisory lock that serialises a grant and a refund of the same store
   * transaction (both look for the ledger row / refund marker only after taking it).
   * Taken after the user locks; a refund holds nothing else.
   */
  async lockTransaction(tx: EntitlementTx, transactionId: string): Promise<void> {
    const key = pendingRefundKey(transactionId);
    const held = this.heldAdvisory.get(tx) ?? new Set<string>();
    this.heldAdvisory.set(tx, held);
    if (held.has(key)) return;
    await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${key}))) AS advisory`;
    held.add(key);
  }

  /**
   * Locks `userIds` plus the current owners of the given store transactions in ONE sorted
   * call. Owners are read first, then re-read under the locks: if one of them is not covered
   * by the locks we hold (a concurrent move), taking it now could break the global order, so
   * we fail with a retryable error instead.
   */
  async lockPurchaseOwners(
    tx: EntitlementTx,
    userIds: readonly string[],
    transactionIds: readonly string[]
  ): Promise<void> {
    await this.lockUsers(tx, [...userIds, ...(await this.ownersOf(tx, transactionIds))]);
    await this.assertOwnersLocked(tx, transactionIds);
  }

  /**
   * Re-reads who owns the given transactions and checks every owner is locked by this transaction
   * (outer locks included). Repeated after waiting for the advisory locks, because a webhook can
   * commit a grant to another user meanwhile; touching that user's row without its lock could undo
   * a refund or clear their expiry. Fails with the retryable 409 instead (nothing written yet).
   */
  async assertOwnersLocked(tx: EntitlementTx, transactionIds: readonly string[]): Promise<void> {
    const held = this.held(tx);
    for (const owner of await this.ownersOf(tx, transactionIds)) {
      if (!held.has(owner)) throw new PurchaseOwnerChangedError();
    }
  }

  private async ownersOf(
    tx: EntitlementTx,
    transactionIds: readonly string[]
  ): Promise<Set<string>> {
    const rows = await tx.subscription.findMany({
      where: { storeTransactionId: { in: [...new Set(transactionIds)] } },
      select: { userId: true },
    });
    return new Set(rows.map((row) => row.userId));
  }
}
