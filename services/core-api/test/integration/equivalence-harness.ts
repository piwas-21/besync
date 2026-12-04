/**
 * Harness of reconcile-equivalence.int-spec.ts: seeds a ledger from a plain description, runs the
 * OLD (one purchase at a time, legacy/) or the NEW (planned batch) reconcile on it, and takes a
 * normalised snapshot of everything that must come out the same.
 */

import type { Logger } from '@nestjs/common';
import { SubscriptionStatus } from '../../prisma/generated/prisma/enums';
import { EntitlementLocks } from '../../src/domains/subscription/services/entitlement-locks';
import { EntitlementService } from '../../src/domains/subscription/services/entitlement.service';
import type {
  EntitlementTx,
  PurchaseInput,
} from '../../src/domains/subscription/services/entitlement.types';
import type { RevenueCatPurchase } from '../../src/domains/subscription/services/revenuecat.client';
import { DAY_MS } from '../../src/domains/subscription/subscription.utils';
import type { IntegrationDb } from './db';
import { grantPass as legacyGrantPass } from './legacy/entitlement-grant';
import {
  lockUngrantedTransactions,
  reconcileRows as legacyReconcileRows,
} from './legacy/entitlement-reconcile';

export const NOW = new Date('2026-03-10T12:00:00.000Z');
const CREATED_BASE = Date.UTC(2026, 0, 1);
const TX_OPTIONS = { timeout: 30_000, maxWait: 10_000 };

export const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export type Product = 'premium_1m' | 'premium_3m' | 'gold_forever';

export interface RowSpec {
  id: number;
  user: number;
  txn: string;
  status: 'ACTIVE' | 'FROZEN' | 'EXPIRED' | 'REFUNDED';
  product?: 'premium_1m' | 'premium_3m';
  /** Window start, in days from NOW. */
  startDay: number;
  /** Window length in days (what is left of a live pass, what is banked on an expired one). */
  remDays: number;
  /** FROZEN only: the freeze moment, in days from NOW. */
  frozenDay?: number;
  /** Creation order of seeded rows (distinct values). */
  created: number;
}

export interface PurchaseSpec {
  txn: string;
  product: Product;
  /** Purchase time, in days from NOW. */
  day: number;
}

export interface Spec {
  /** Users to create (the target may be left out on purpose). */
  users: { id: number; staleTier?: 'WEEKLY' | 'MONTHLY' }[];
  rows: RowSpec[];
  markers: { id: string; type: string }[];
  target: number;
  purchases: PurchaseSpec[];
}

const TIERS = { premium_1m: 'MONTHLY', premium_3m: 'QUARTERLY' } as const;
const DAYS = { premium_1m: 30, premium_3m: 90 } as const;
const at = (days: number) => new Date(NOW.getTime() + days * DAY_MS);

export async function seed(db: IntegrationDb, spec: Spec): Promise<void> {
  await db.prisma.user.createMany({
    data: spec.users.map((u) => ({
      id: uid(u.id),
      email: `u${u.id}@int.test`,
      passwordHash: 'x',
      ...(u.staleTier ? { subscriptionTier: u.staleTier, subscriptionExpires: at(400) } : {}),
    })),
  });
  await db.prisma.subscription.createMany({
    data: spec.rows.map((r) => {
      const product = r.product ?? 'premium_1m';
      return {
        id: uid(1000 + r.id),
        userId: uid(r.user),
        tier: TIERS[product],
        startDate: at(r.startDay),
        endDate: at(r.startDay + r.remDays),
        totalDays: DAYS[product],
        remainingDays: Math.ceil(r.remDays),
        isFrozen: r.status === 'FROZEN',
        frozenAt: r.status === 'FROZEN' ? at(r.frozenDay ?? 0) : null,
        store: 'APP_STORE' as const,
        productId: product,
        storeTransactionId: r.txn,
        environment: 'PRODUCTION' as const,
        status: SubscriptionStatus[r.status],
        createdAt: new Date(CREATED_BASE + r.created * 1000),
      };
    }),
  });
  if (spec.markers.length > 0) {
    await db.prisma.paymentWebhookEvent.createMany({ data: spec.markers.map((m) => ({ ...m })) });
  }
}

const toPurchases = (spec: Spec): RevenueCatPurchase[] =>
  spec.purchases.map((p) => ({
    transactionId: p.txn,
    productId: p.product,
    store: 'APP_STORE',
    environment: 'PRODUCTION',
    purchasedAt: at(p.day),
  }));

export type Counts = { granted: number; moved: number };

/** The NEW implementation, through the public service entry point. */
export async function runNew(db: IntegrationDb, spec: Spec): Promise<Counts> {
  const service = new EntitlementService(db.prisma as never, { get: () => 'test' } as never);
  return db.prisma.$transaction(
    (tx) =>
      service.reconcilePurchases(
        tx as unknown as EntitlementTx,
        uid(spec.target),
        toPurchases(spec),
        NOW
      ),
    TX_OPTIONS
  );
}

/**
 * The OLD implementation, driven exactly like EntitlementService.reconcilePurchases drove it at
 * 3af8dbd: lock owners, lock the ungranted transactions, then walk the purchases one at a time.
 * The one thing added is a strictly increasing created_at on every pass the old code creates:
 * its database default (now() at millisecond resolution) can tie, and a tie falls back to the
 * random id, which would make the comparison itself nondeterministic. The tie case has its own
 * scenario that compares sets instead.
 */
export async function runOld(
  db: IntegrationDb,
  spec: Spec,
  options: { stampCreatedAt: boolean } = { stampCreatedAt: true }
): Promise<Counts> {
  const purchases = toPurchases(spec);
  const locks = new EntitlementLocks();
  let clock = Date.now();
  return db.prisma.$transaction(async (raw) => {
    const plain = raw as unknown as EntitlementTx;
    const tx = options.stampCreatedAt ? stampCreatedAt(plain, () => (clock += 1)) : plain;
    await locks.lockPurchaseOwners(
      tx,
      [uid(spec.target)],
      purchases.map((p) => p.transactionId)
    );
    await lockUngrantedTransactions(tx, locks, purchases);
    const deps = {
      locks,
      logger: { warn: () => undefined } as unknown as Logger,
      grant: (t: EntitlementTx, owner: string, input: PurchaseInput, at2: Date) =>
        legacyGrantPass(t, locks, owner, input, at2),
    };
    return legacyReconcileRows(tx, deps, uid(spec.target), purchases, NOW);
  }, TX_OPTIONS);
}

function stampCreatedAt(tx: EntitlementTx, next: () => number): EntitlementTx {
  const subscription = new Proxy(tx.subscription, {
    get(target, prop) {
      const value = Reflect.get(target, prop) as unknown;
      if (prop === 'create') {
        return (args: { data: object }) =>
          tx.subscription.create({
            ...args,
            data: { ...args.data, createdAt: new Date(next()) },
          } as never);
      }
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  return new Proxy(tx, {
    get(target, prop) {
      if (prop === 'subscription') return subscription;
      const value = Reflect.get(target, prop) as unknown;
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

/**
 * Everything the equivalence is about, normalised:
 * - rows are keyed by store transaction id; the id of a row the run created is 'NEW' (random
 *   uuid), seeded ids are kept;
 * - created_at is dropped (the run's own clock) and replaced by `createdOrder`, the transaction
 *   ids in creation order, which is what decides the layout order;
 * - updated_at is dropped everywhere (set by each run's clock; both only set it on rows they write).
 */
export async function snapshot(db: IntegrationDb, spec: Spec) {
  const seeded = new Set(spec.rows.map((r) => uid(1000 + r.id)));
  const rows = await db.prisma.subscription.findMany({
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  const users = await db.prisma.user.findMany({ orderBy: { id: 'asc' } });
  const events = await db.prisma.paymentWebhookEvent.findMany({ orderBy: { id: 'asc' } });
  const ledger = Object.fromEntries(
    rows.map((r) => [
      r.storeTransactionId,
      {
        id: seeded.has(r.id) ? r.id : 'NEW',
        userId: r.userId,
        status: r.status,
        startDate: r.startDate.toISOString(),
        endDate: r.endDate.toISOString(),
        remainingDays: r.remainingDays,
        isFrozen: r.isFrozen,
        frozenAt: r.frozenAt?.toISOString() ?? null,
        tier: r.tier,
        totalDays: r.totalDays,
        usedDays: r.usedDays,
        freezeCount: r.freezeCount,
        maxFreezes: r.maxFreezes,
        productId: r.productId,
        store: r.store,
        environment: r.environment,
        amount: r.amount?.toString() ?? null,
        currency: r.currency,
        autoRenewalEnabled: r.autoRenewalEnabled,
        createdAt: seeded.has(r.id) ? r.createdAt.toISOString() : 'NEW',
      },
    ])
  );
  return {
    ledger,
    createdOrder: rows.filter((r) => !seeded.has(r.id)).map((r) => r.storeTransactionId),
    users: users.map((u) => ({
      id: u.id,
      tier: u.subscriptionTier,
      expires: u.subscriptionExpires?.toISOString() ?? null,
    })),
    markers: events.map((e) => ({ id: e.id, type: e.type, appUserId: e.appUserId })),
  };
}
