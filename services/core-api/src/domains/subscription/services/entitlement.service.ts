/**
 * Entitlement Service
 *
 * Writes premium entitlement (User.subscriptionTier / subscriptionExpires + Subscription rows).
 * Used by the RevenueCat webhook, POST /subscription/sync and pause/resume.
 *
 * Model (one canonical layout):
 * - Each purchased pass is one Subscription row (ledger). A user's LIVE passes (ACTIVE or
 *   FROZEN) are always laid back-to-back in purchase order. After EVERY grant, pause, resume,
 *   refund or move the live passes are re-laid (see relay): each keeps exactly the time it still
 *   has left, so what a pass has left is always readable from its own window and the sum of the
 *   live passes' remaining time equals the user's remaining entitlement.
 *   - active:  windows start at "now", User.subscriptionExpires = end of the last pass
 *   - paused:  windows start at frozenAt (time does not pass), User.subscriptionExpires = null
 * - Stacking: a new pass is appended after the last one (= max(now, expiry) + days).
 * - Pause stores nothing but the layout; resume re-lays from now, so no time is ever gained
 *   or lost (all maths in ms). A purchase made while paused stays paused: its days are added to
 *   the saved time and the passes resume together.
 * - A refund (or revoke by transfer) removes exactly the time that pass still has left.
 *   A refund that arrives before its purchase is stored as a zero-day REFUNDED row, so the
 *   purchase is never granted later.
 * - A pass revoked by a transfer is EXPIRED with its remaining time banked in its window
 *   length; if the purchase is reclaimed it gets that time back.
 * - A store transaction is granted AT MOST ONCE, EVER: the first grant writes a permanent marker
 *   `txn:<transactionId>` in payment_webhook_events (same transaction, under the advisory lock
 *   below, no FK, never cleaned up), so even after the account and its Subscription rows are
 *   deleted the purchase cannot be granted again to another account. A late grant (late webhook,
 *   /sync restore) is a normal grant: full days, appended after the existing passes. A TRANSFER
 *   only moves an existing row and never needs a new grant.
 * - Pauses are counted per user, from an append-only pause log in payment_webhook_events
 *   (ids `pause:<userId>:<n>`, see pauseCount); a transferred pass never moves them. When a user
 *   has no log yet, the legacy per-pass Subscription.freezeCount (max over their passes) seeds it.
 * - A refund for a purchase we cannot attribute to a user (anonymous / unknown app_user_id) is
 *   stored as a marker in payment_webhook_events keyed by the transaction id; the purchase is
 *   never granted afterwards (webhook or /sync). A grant and such a refund of the same
 *   transaction are serialised by a transaction-scoped advisory lock (lockTransaction): the
 *   grant looks for the ledger row / marker only AFTER taking it, and the refund records its
 *   marker only if no ledger row appeared meanwhile.
 * - All writes for a user run under a row lock on users (SELECT ... FOR UPDATE). Locks are taken
 *   in globally sorted id order: lockPurchaseOwners takes the whole set of users a unit of work
 *   touches in ONE call before any work, and lockUsers refuses (retryable 409) to take a lock
 *   lower than one the transaction already holds. Order of lock kinds: user rows, then the
 *   per-transaction advisory lock (a refund only ever holds the advisory lock).
 *
 * Every method that takes `tx` must be called inside prisma.$transaction.
 */

import { createHash } from 'node:crypto';
import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/prisma/prisma.service';
import type { Subscription } from '../../../../prisma/generated/prisma/client';
import {
  SubscriptionEnvironment,
  SubscriptionStatus,
  SubscriptionStore,
  SubscriptionTier,
} from '../../../../prisma/generated/prisma/enums';
import { getPremiumProduct } from '../subscription.products';
import { RevenueCatPurchase } from './revenuecat.client';
import {
  DAY_MS,
  DEFAULT_MAX_FREEZES,
  freezeAllowance,
  passRemainingMs,
} from '../subscription.utils';

export type EntitlementTx = Pick<
  PrismaService,
  'user' | 'subscription' | 'paymentWebhookEvent' | '$queryRaw'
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

interface Pass {
  row: Subscription;
  remMs: number;
}

interface Layout {
  /** The user's passes are paused; windows are measured from this moment. */
  frozenAt: Date | null;
  passes: Pass[];
}

const LIVE_STATUSES = [SubscriptionStatus.ACTIVE, SubscriptionStatus.FROZEN];

const PENDING_REFUND_EVENT_TYPE = 'PENDING_REFUND';
const GRANTED_TXN_EVENT_TYPE = 'STORE_TRANSACTION';
const PAUSE_EVENT_TYPE = 'PREMIUM_PAUSE';

/** payment_webhook_events id of a user's n-th Flex Premium pause (n starts at 1). */
function pauseLogKey(userId: string, n: number): string {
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

const byPurchaseOrder = (a: Pass, b: Pass): number =>
  a.row.createdAt.getTime() - b.row.createdAt.getTime() || (a.row.id < b.row.id ? -1 : 1);

@Injectable()
export class EntitlementService {
  private readonly logger = new Logger(EntitlementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService
  ) {}

  /**
   * Sandbox purchases are accepted only in development/test, or when
   * REVENUECAT_ALLOW_SANDBOX=true. Everything else (production, staging, unset) rejects them.
   */
  isSandboxAllowed(): boolean {
    if (this.config.get<string>('REVENUECAT_ALLOW_SANDBOX') === 'true') return true;
    const env = this.config.get<string>('NODE_ENV');
    return env === 'development' || env === 'test';
  }

  /**
   * Pauses a user has used (log only). The pause log is append-only with contiguous ids per user
   * (`pause:<userId>:1`, `:2`, ...), so the count is the number of consecutive ids found; at most
   * `cap` primary-key lookups, and independent of which passes the user owns now.
   */
  async pausesUsed(
    db: Pick<PrismaService, 'paymentWebhookEvent'>,
    userId: string,
    cap: number = DEFAULT_MAX_FREEZES
  ): Promise<number> {
    let used = 0;
    while (used < cap) {
      const entry = await db.paymentWebhookEvent.findUnique({
        where: { id: pauseLogKey(userId, used + 1) },
        select: { id: true },
      });
      if (!entry) break;
      used += 1;
    }
    return used;
  }

  /**
   * Pauses used by a user, and how many of them come only from the legacy per-pass counter.
   * The log wins; with an empty log the legacy Subscription.freezeCount (max over the user's
   * passes) is the starting point, read-time only. pause() writes the seed into the log.
   */
  async pauseCount(
    db: Pick<PrismaService, 'paymentWebhookEvent'>,
    userId: string,
    rows: ReadonlyArray<{ freezeCount?: number | null; maxFreezes: number }>
  ): Promise<{ used: number; legacy: number }> {
    const logged = await this.pausesUsed(db, userId, freezeAllowance(0, rows).max);
    if (logged > 0) return { used: logged, legacy: 0 };
    const legacy = rows.reduce((m, r) => Math.max(m, r.freezeCount ?? 0), 0);
    return { used: legacy, legacy };
  }

  private readonly heldLocks = new WeakMap<object, Set<string>>();

  private held(tx: EntitlementTx): Set<string> {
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
    for (const id of [...new Set(userIds)].sort()) {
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
  private async lockTransaction(tx: EntitlementTx, transactionId: string): Promise<void> {
    const key = pendingRefundKey(transactionId);
    const held = this.heldAdvisory.get(tx) ?? new Set<string>();
    this.heldAdvisory.set(tx, held);
    if (held.has(key)) return;
    await tx.$queryRaw`SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext(${key}))) AS advisory`;
    held.add(key);
  }

  private readonly heldAdvisory = new WeakMap<object, Set<string>>();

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

  private async ownersOf(
    tx: EntitlementTx,
    transactionIds: readonly string[]
  ): Promise<Set<string>> {
    const found = new Set<string>();
    for (const transactionId of new Set(transactionIds)) {
      const row = await tx.subscription.findUnique({
        where: { storeTransactionId: transactionId },
        select: { userId: true },
      });
      if (row) found.add(row.userId);
    }
    return found;
  }

  /**
   * Re-reads who owns the given transactions and checks every owner is locked by this transaction
   * (outer locks included). Repeated after waiting for the advisory locks, because a webhook can
   * commit a grant to another user meanwhile; touching that user's row without its lock could undo
   * a refund or clear their expiry. Fails with the retryable 409 instead (nothing written yet).
   */
  private async assertOwnersLocked(
    tx: EntitlementTx,
    transactionIds: readonly string[]
  ): Promise<void> {
    const held = this.held(tx);
    for (const owner of await this.ownersOf(tx, transactionIds)) {
      if (!held.has(owner)) throw new PurchaseOwnerChangedError();
    }
  }

  // ---------------------------------------------------------------------------
  // Purchases
  // ---------------------------------------------------------------------------

  /** Grants a purchased pass, idempotent on the store transaction id. */
  async grantPurchase(
    tx: EntitlementTx,
    userId: string,
    input: PurchaseInput,
    now: Date = new Date()
  ): Promise<GrantOutcome> {
    const product = getPremiumProduct(input.productId);
    if (!product) return 'unknown_product';

    const existing = await tx.subscription.findUnique({
      where: { storeTransactionId: input.transactionId },
      select: { id: true },
    });
    // Also true for a refund that arrived first (zero-day REFUNDED row): never granted.
    if (existing) return 'duplicate';

    await this.lockUsers(tx, [userId]);
    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) return 'unknown_user';

    // Serialise with a refund of the same transaction, then look again: the row or the marker
    // may have been committed while we waited.
    await this.lockTransaction(tx, input.transactionId);
    const raced = await tx.subscription.findUnique({
      where: { storeTransactionId: input.transactionId },
      select: { id: true },
    });
    if (raced) return 'duplicate';
    // A refund arrived before we could attribute it to a user: never grant.
    if (await this.hasPendingRefundMarker(tx, input.transactionId)) return 'refunded';
    // Granted before (even if that account and its rows are gone by now): never grant twice.
    if (await this.hasEvent(tx, grantedTransactionKey(input.transactionId))) return 'duplicate';

    // The marker is written in this transaction, under the advisory lock: at most one grant ever.
    await tx.paymentWebhookEvent.create({
      data: {
        id: grantedTransactionKey(input.transactionId),
        type: GRANTED_TXN_EVENT_TYPE,
        appUserId: userId,
      },
    });

    // A paused user stays paused: the new pass joins the saved time and resumes with it.
    const layout = await this.loadLayout(tx, userId, now);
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
        ...(input.currency && input.currency.length === 3
          ? { currency: input.currency.toUpperCase() }
          : {}),
      },
    });
    await this.relay(
      tx,
      userId,
      [...layout.passes, { row, remMs: product.days * DAY_MS }],
      layout.frozenAt,
      now
    );
    return 'granted';
  }

  /**
   * Marks a pass REFUNDED and removes exactly the time it still has left.
   * If the purchase is unknown and `pending` is given, a zero-day REFUNDED row is recorded so
   * the purchase is never granted when it arrives later.
   */
  async refundPurchase(
    tx: EntitlementTx,
    transactionId: string,
    now: Date = new Date(),
    pending?: PendingRefund
  ): Promise<RefundOutcome> {
    const found = await tx.subscription.findUnique({
      where: { storeTransactionId: transactionId },
    });

    if (!found) {
      if (!pending) return 'unknown_transaction';
      // Serialise with a grant of the same transaction; if it committed a row meanwhile, fail
      // (nothing written) and let the retry refund that row.
      await this.lockTransaction(tx, transactionId);
      const raced = await tx.subscription.findUnique({
        where: { storeTransactionId: transactionId },
        select: { id: true },
      });
      if (raced) throw new PurchaseOwnerChangedError();
      return pending.userId !== null
        ? this.recordPendingRefund(tx, pending.userId, pending.input, now)
        : this.recordRefundMarker(tx, transactionId, pending.appUserId);
    }
    if (found.status === SubscriptionStatus.REFUNDED) return 'duplicate';

    await this.lockUsers(tx, [found.userId]);
    // Re-read under the lock: a concurrent refund may have won the race, or the pass moved.
    const row = await tx.subscription.findUnique({ where: { id: found.id } });
    if (!row || row.status === SubscriptionStatus.REFUNDED) return 'duplicate';
    if (row.userId !== found.userId) throw new PurchaseOwnerChangedError();

    await this.detachRow(tx, row, SubscriptionStatus.REFUNDED, now);
    return 'refunded';
  }

  /**
   * Revokes the pass of a user it was transferred away from (RevenueCat TRANSFER) when the
   * purchase is not owned by a known user anymore. Its remaining time is banked on the row.
   */
  async revokeTransferred(
    tx: EntitlementTx,
    row: Subscription,
    now: Date = new Date()
  ): Promise<void> {
    await this.lockUsers(tx, [row.userId]);
    const fresh = await tx.subscription.findUnique({ where: { id: row.id } });
    if (!fresh || !LIVE_STATUSES.includes(fresh.status as (typeof LIVE_STATUSES)[number])) return;
    if (fresh.userId !== row.userId) throw new PurchaseOwnerChangedError();
    await this.detachRow(tx, fresh, SubscriptionStatus.EXPIRED, now);
  }

  /**
   * Makes `userId` own every given RevenueCat purchase: missing ones are granted, ones owned
   * by another user are moved (their remaining time goes with them), and a pass this user lost
   * through a transfer is given back with the time it had left. Idempotent.
   */
  async reconcilePurchases(
    tx: EntitlementTx,
    userId: string,
    purchases: readonly RevenueCatPurchase[],
    now: Date = new Date()
  ): Promise<{ granted: number; moved: number }> {
    const usable = purchases.filter(
      (p) => p.environment !== SubscriptionEnvironment.SANDBOX || this.isSandboxAllowed()
    );

    // Lock every user involved up front, in one sorted call (re-entrant when a caller such as
    // the TRANSFER handler already locked the whole set).
    await this.lockPurchaseOwners(
      tx,
      [userId],
      usable.map((p) => p.transactionId)
    );

    // Transactions without a ledger row may be granted below: take their advisory locks up front
    // in sorted transaction-id order (two syncs can then never wait on each other in a cycle).
    const unknown: string[] = [];
    for (const purchase of usable) {
      const known = await tx.subscription.findUnique({
        where: { storeTransactionId: purchase.transactionId },
        select: { id: true },
      });
      if (!known) unknown.push(purchase.transactionId);
    }
    for (const transactionId of [...new Set(unknown)].sort()) {
      await this.lockTransaction(tx, transactionId);
    }
    // We may have waited: a grant to another user can have committed meanwhile.
    await this.assertOwnersLocked(
      tx,
      usable.map((p) => p.transactionId)
    );

    let granted = 0;
    let moved = 0;
    // Stack restored passes in the order they were bought (stable for equal times).
    const inPurchaseOrder = [...usable].sort(
      (a, b) => a.purchasedAt.getTime() - b.purchasedAt.getTime()
    );
    for (const purchase of inPurchaseOrder) {
      const row = await tx.subscription.findUnique({
        where: { storeTransactionId: purchase.transactionId },
      });

      if (!row) {
        const outcome = await this.grantPurchase(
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
        if (outcome === 'granted') granted += 1;
      } else if (row.status === SubscriptionStatus.REFUNDED) {
        continue;
      } else if (row.userId !== userId) {
        if (!this.held(tx).has(row.userId)) throw new PurchaseOwnerChangedError();
        await this.moveRow(tx, row, userId, now);
        moved += 1;
      } else if (row.status === SubscriptionStatus.EXPIRED && passRemainingMs(row, now) > 0) {
        // Revoked by a transfer, now reclaimed by the same user: give the banked time back.
        if (!this.held(tx).has(row.userId)) throw new PurchaseOwnerChangedError();
        await this.attachRow(tx, row, userId, passRemainingMs(row, now), now);
        moved += 1;
      }
    }
    return { granted, moved };
  }

  // ---------------------------------------------------------------------------
  // Pause / resume (Flex Premium)
  // ---------------------------------------------------------------------------

  async pause(userId: string, now: Date = new Date()): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUsers(tx, [userId]);
      const layout = await this.loadLayout(tx, userId, now);
      if (layout.frozenAt) {
        throw new ConflictException('Your Premium is already paused');
      }
      const live = layout.passes.filter((p) => p.remMs > 0);
      if (live.length === 0) {
        throw new ConflictException('You have no active Premium to pause');
      }

      const passRows = await tx.subscription.findMany({ where: { userId } });
      const { used, legacy } = await this.pauseCount(tx, userId, passRows);
      const allowance = freezeAllowance(used, passRows);
      if (allowance.left <= 0) {
        throw new ConflictException('You have used all your pauses');
      }

      // Re-lay from now with everything frozen: the windows now hold the saved time exactly.
      await this.relay(tx, userId, layout.passes, now, now);
      // Logged for the user (not on a pass): it stays with them whatever happens to their passes.
      // The id is unique per (user, n), so a double count is impossible even without the lock.
      // The legacy per-pass count (if any) is written into the log first, so the count never drops.
      for (let n = 1; n <= legacy; n += 1) {
        await tx.paymentWebhookEvent.create({
          data: { id: pauseLogKey(userId, n), type: PAUSE_EVENT_TYPE, appUserId: userId },
        });
      }
      await tx.paymentWebhookEvent.create({
        data: { id: pauseLogKey(userId, used + 1), type: PAUSE_EVENT_TYPE, appUserId: userId },
      });
    });
  }

  async resume(userId: string, now: Date = new Date()): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lockUsers(tx, [userId]);
      const layout = await this.loadLayout(tx, userId, now);
      if (!layout.frozenAt) {
        throw new ConflictException('Your Premium is not paused');
      }
      await this.relay(tx, userId, layout.passes, null, now);
    });
  }

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  /** Loads the user's live passes with the time each has left. */
  private async loadLayout(tx: EntitlementTx, userId: string, now: Date): Promise<Layout> {
    const live = await tx.subscription.findMany({
      where: { userId, status: { in: LIVE_STATUSES } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const frozen = live.find((r) => r.isFrozen);
    const frozenAt = frozen ? (frozen.frozenAt ?? now) : null;
    const passes = live.map((row) => ({ row, remMs: passRemainingMs(row, now) }));
    return { frozenAt, passes };
  }

  /**
   * Re-lays `passes` back-to-back in purchase order and updates the user's aggregate.
   * `frozenAt` set: paused layout (windows start there, expiry cleared); null: active layout
   * (windows start at `now`, expiry = end of the last pass). Passes with nothing left become
   * EXPIRED. Returns the rows that stay live.
   */
  private async relay(
    tx: EntitlementTx,
    userId: string,
    passes: Pass[],
    frozenAt: Date | null,
    now: Date
  ): Promise<Subscription[]> {
    const base = frozenAt ?? now;
    let cursor = base.getTime();
    const kept: Subscription[] = [];

    for (const pass of [...passes].sort(byPurchaseOrder)) {
      if (pass.remMs <= 0) {
        await tx.subscription.update({
          where: { id: pass.row.id },
          data: {
            status: SubscriptionStatus.EXPIRED,
            isFrozen: false,
            frozenAt: null,
            startDate: base,
            endDate: base,
            remainingDays: 0,
          },
        });
        continue;
      }
      const startDate = new Date(cursor);
      cursor += pass.remMs;
      kept.push(
        await tx.subscription.update({
          where: { id: pass.row.id },
          data: {
            startDate,
            endDate: new Date(cursor),
            remainingDays: Math.ceil(pass.remMs / DAY_MS),
            isFrozen: frozenAt !== null,
            frozenAt,
            status: frozenAt ? SubscriptionStatus.FROZEN : SubscriptionStatus.ACTIVE,
          },
        })
      );
    }

    const last = kept[kept.length - 1];
    await tx.user.update({
      where: { id: userId },
      data: last
        ? { subscriptionTier: last.tier, subscriptionExpires: frozenAt ? null : new Date(cursor) }
        : { subscriptionTier: SubscriptionTier.FREE, subscriptionExpires: null },
    });
    return kept;
  }

  /**
   * Takes a pass out of its user's layout and gives it `status`:
   * REFUNDED loses its time; EXPIRED banks it in the window length (see passRemainingMs).
   * Returns the time the pass still had left.
   */
  private async detachRow(
    tx: EntitlementTx,
    row: Subscription,
    status: SubscriptionStatus,
    now: Date
  ): Promise<number> {
    const layout = await this.loadLayout(tx, row.userId, now);
    const mine = layout.passes.find((p) => p.row.id === row.id);
    const remMs = mine ? mine.remMs : passRemainingMs(row, now);

    if (mine) {
      await this.relay(
        tx,
        row.userId,
        layout.passes.filter((p) => p.row.id !== row.id),
        layout.frozenAt,
        now
      );
    }

    const banked = status === SubscriptionStatus.EXPIRED ? remMs : 0;
    await tx.subscription.update({
      where: { id: row.id },
      data: {
        status,
        isFrozen: false,
        frozenAt: null,
        startDate: now,
        endDate: new Date(now.getTime() + banked),
        remainingDays: Math.ceil(banked / DAY_MS),
      },
    });
    return remMs;
  }

  /**
   * Moves a pass to another user together with the time it has left.
   * Precondition: the caller already holds the locks of both users (lockPurchaseOwners).
   */
  private async moveRow(
    tx: EntitlementTx,
    row: Subscription,
    toUserId: string,
    now: Date
  ): Promise<void> {
    const fresh = await tx.subscription.findUnique({ where: { id: row.id } });
    if (!fresh || fresh.userId === toUserId || fresh.status === SubscriptionStatus.REFUNDED) return;
    if (fresh.userId !== row.userId || !this.held(tx).has(fresh.userId))
      throw new PurchaseOwnerChangedError();

    // Measured on the sender's own layout (from frozenAt when the sender is paused).
    const remMs = await this.detachRow(tx, fresh, SubscriptionStatus.EXPIRED, now);

    const target = await tx.user.findUnique({ where: { id: toUserId }, select: { id: true } });
    if (!target) {
      this.logger.warn(`Transfer target ${toUserId} not found; pass ${fresh.id} stays revoked`);
      return;
    }
    const detached = await tx.subscription.findUnique({ where: { id: fresh.id } });
    await this.attachRow(tx, detached!, toUserId, remMs, now);
  }

  /**
   * Puts a pass (with `remMs` left) into `userId`'s layout; with nothing left it only changes owner.
   * Precondition: the caller already holds the lock of `userId`.
   */
  private async attachRow(
    tx: EntitlementTx,
    row: Subscription,
    userId: string,
    remMs: number,
    now: Date
  ): Promise<void> {
    if (remMs <= 0) {
      await tx.subscription.update({
        where: { id: row.id },
        data: {
          userId,
          status: SubscriptionStatus.EXPIRED,
          isFrozen: false,
          frozenAt: null,
          startDate: now,
          endDate: now,
        },
      });
      return;
    }

    const layout = await this.loadLayout(tx, userId, now);
    const moved = await tx.subscription.update({
      where: { id: row.id },
      data: {
        userId,
        status: layout.frozenAt ? SubscriptionStatus.FROZEN : SubscriptionStatus.ACTIVE,
      },
    });
    await this.relay(tx, userId, [...layout.passes, { row: moved, remMs }], layout.frozenAt, now);
  }

  /** Stores a refund that arrived before its purchase, so the purchase is never granted. */
  private async recordPendingRefund(
    tx: EntitlementTx,
    userId: string,
    input: PurchaseInput,
    now: Date
  ): Promise<RefundOutcome> {
    const product = getPremiumProduct(input.productId);
    if (!product) return 'unknown_transaction';
    // The transaction counts as consumed for good, even if this row goes away with the account.
    if (!(await this.hasEvent(tx, grantedTransactionKey(input.transactionId)))) {
      await tx.paymentWebhookEvent.create({
        data: {
          id: grantedTransactionKey(input.transactionId),
          type: GRANTED_TXN_EVENT_TYPE,
          appUserId: userId,
        },
      });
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
    this.logger.warn(
      `Refund for ${input.transactionId} arrived before its purchase; recorded as pending`
    );
    return 'recorded_pending';
  }

  private async hasEvent(
    tx: Pick<PrismaService, 'paymentWebhookEvent'>,
    id: string
  ): Promise<boolean> {
    const found = await tx.paymentWebhookEvent.findUnique({ where: { id }, select: { id: true } });
    return !!found;
  }

  private hasPendingRefundMarker(tx: EntitlementTx, transactionId: string): Promise<boolean> {
    return this.hasEvent(tx, pendingRefundKey(transactionId));
  }

  /**
   * Stores a refund we cannot attribute to a user (anonymous or unknown app_user_id), keyed by the
   * store transaction id, so a later alias / webhook grant / /sync restore of it is never applied.
   */
  private async recordRefundMarker(
    tx: EntitlementTx,
    transactionId: string,
    appUserId: string | null
  ): Promise<RefundOutcome> {
    if (await this.hasPendingRefundMarker(tx, transactionId)) return 'duplicate';
    await tx.paymentWebhookEvent.create({
      data: {
        id: pendingRefundKey(transactionId),
        type: PENDING_REFUND_EVENT_TYPE,
        appUserId: appUserId ? appUserId.slice(0, 255) : null,
      },
    });
    this.logger.warn(
      `Refund for ${transactionId} could not be attributed to a user; recorded as pending`
    );
    return 'recorded_pending';
  }
}
