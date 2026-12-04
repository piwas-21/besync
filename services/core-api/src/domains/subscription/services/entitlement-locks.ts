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
   * order (deadlock risk), so that fails with a retryable 409 instead (before anything is locked).
   *
   * The rest is locked in ONE statement. PostgreSQL puts the LockRows node above the Sort node,
   * so rows are locked in the order `ORDER BY id` returns them: ascending uuid order, which for
   * canonical lowercase uuids equals compareIds (uuid compares bytewise, the hex text compares
   * by code unit). The ids are canonical lowercase by contract: callers pass the text PostgreSQL
   * returns, or lowercase it where an external id enters (see revenuecat-webhook.service.ts); an
   * uppercase id would sort differently here than the rows lock in the database.
   * Proven on a real database in test/integration/entitlement-locks.int-spec.ts.
   */
  async lockUsers(tx: EntitlementTx, userIds: readonly string[]): Promise<void> {
    const held = this.held(tx);
    const fresh = [...new Set(userIds)].sort(compareIds).filter((id) => !held.has(id));
    const lowest = fresh[0];
    if (lowest === undefined) return;
    for (const other of held) {
      if (other > lowest) throw new PurchaseOwnerChangedError();
    }
    await tx.$queryRaw`SELECT id FROM users WHERE id = ANY(${fresh}::uuid[]) ORDER BY id FOR UPDATE`;
    for (const id of fresh) held.add(id);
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
   * Like lockTransaction for many store transactions, in ONE statement and in lock-id order: the
   * lock actually taken is hashtext(key), so that is the order that must be global; the byte order
   * of the key (COLLATE "C", independent of the database collation) only breaks ties between keys
   * with the same hash (the same lock, so a tie costs nothing but must still be deterministic).
   * Ordered by the key text alone, two callers could take the same locks in opposite orders (the
   * text order and the hash order differ) and wait on each other in a cycle.
   *
   * The sort lives in a subquery that DISTINCT and ORDER BY keep from being flattened into the
   * outer query, and the outer select has no join, sort or filter of its own: it projects the lock
   * call row by row as the subquery returns them, so the locks are taken in the subquery's order.
   * (A volatile call in the target list of an ordered select is only evaluated in that order when
   * nothing above reorders the rows; that is why the ordering is not left to the outer query.)
   * pg_advisory_xact_lock returns void, which Prisma cannot read back, hence the ::text cast.
   * Proven on a real database in test/integration/entitlement-locks.int-spec.ts.
   */
  async lockTransactions(tx: EntitlementTx, transactionIds: readonly string[]): Promise<void> {
    const held = this.heldAdvisory.get(tx) ?? new Set<string>();
    this.heldAdvisory.set(tx, held);
    const keys = [...new Set(transactionIds.map(pendingRefundKey))].filter((key) => !held.has(key));
    if (keys.length === 0) return;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(s.k))::text AS locked FROM (SELECT k FROM (SELECT DISTINCT k FROM unnest(${keys}::text[]) AS t(k)) AS d ORDER BY hashtext(k), k COLLATE "C") AS s`;
    for (const key of keys) held.add(key);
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
