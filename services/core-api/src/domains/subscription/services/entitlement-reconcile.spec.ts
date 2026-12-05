import type { EntitlementLocks } from './entitlement-locks';
import {
  ledgerTransactionIds,
  lockUngrantedTransactions,
  reconcileRows,
} from './entitlement-reconcile';
import { EntitlementService } from './entitlement.service';
import { PurchaseOwnerChangedError } from './entitlement.types';
import type { EntitlementTx } from './entitlement.types';
import { FakePrisma } from '../testing/fake-prisma';
import { pendingRefundKey } from './entitlement-markers';
import type { RevenueCatPurchase } from './revenuecat.client';

import { asPromise } from '../../../common/async/as-promise';
function fakeTx(ledger: readonly string[]) {
  const findMany = jest.fn((args: { where: { storeTransactionId: { in: string[] } } }) =>
    asPromise(() =>
      ledger
        .filter((id) => args.where.storeTransactionId.in.includes(id))
        .map((storeTransactionId) => ({ storeTransactionId }))
    )
  );
  const findUnique = jest.fn();
  const tx = { subscription: { findMany, findUnique } } as unknown as EntitlementTx;
  return { tx, findMany, findUnique };
}

function fakeLocks() {
  const calls: string[] = [];
  const locks = {
    lockTransactions: jest.fn((_tx: EntitlementTx, ids: readonly string[]) =>
      asPromise(() => {
        calls.push(`lock:${ids.join(',')}`);
      })
    ),
    assertOwnersLocked: jest.fn((_tx: EntitlementTx, ids: readonly string[]) =>
      asPromise(() => {
        calls.push(`assert:${ids.join(',')}`);
      })
    ),
  } as unknown as EntitlementLocks;
  return { locks, calls };
}

const purchase = (transactionId: string) => ({ transactionId }) as RevenueCatPurchase;

describe('ledgerTransactionIds', () => {
  it('looks up every id with one query and returns the ones that have a ledger row', async () => {
    const { tx, findMany, findUnique } = fakeTx(['tx-b']);

    const found = await ledgerTransactionIds(tx, ['tx-a', 'tx-b', 'tx-b']);

    expect(found).toEqual(new Set(['tx-b']));
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith({
      where: { storeTransactionId: { in: ['tx-a', 'tx-b'] } },
      select: { storeTransactionId: true },
    });
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('makes no query for an empty list', async () => {
    const { tx, findMany } = fakeTx([]);

    expect(await ledgerTransactionIds(tx, [])).toEqual(new Set());
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe('lockUngrantedTransactions', () => {
  it('locks only transactions without a ledger row, in one call, then re-checks owners', async () => {
    const { tx, findMany } = fakeTx(['tx-known']);
    const { locks, calls } = fakeLocks();

    await lockUngrantedTransactions(tx, locks, [
      purchase('tx-b'),
      purchase('tx-known'),
      purchase('Tx-c'),
      purchase('tx-b'),
    ]);

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(['lock:tx-b,Tx-c,tx-b', 'assert:tx-b,tx-known,Tx-c,tx-b']);
  });

  it('asks to lock nothing when every purchase is already in the ledger', async () => {
    const { tx } = fakeTx(['tx-a', 'tx-b']);
    const { locks, calls } = fakeLocks();

    await lockUngrantedTransactions(tx, locks, [purchase('tx-a'), purchase('tx-b')]);

    expect(calls).toEqual(['lock:', 'assert:tx-a,tx-b']); // nothing to lock (a no-op there)
  });

  it('still re-checks owners for an empty purchase list without querying the ledger', async () => {
    const { tx, findMany } = fakeTx([]);
    const { locks, calls } = fakeLocks();

    await lockUngrantedTransactions(tx, locks, []);

    expect(findMany).not.toHaveBeenCalled();
    expect(calls).toEqual(['lock:', 'assert:']);
  });
});

describe('reconcileRows (through EntitlementService.reconcilePurchases)', () => {
  const NOW = new Date('2026-01-10T00:00:00Z');
  const bought = (transactionId: string, day: number, productId = 'premium_1m') =>
    ({
      transactionId,
      productId,
      store: 'APP_STORE',
      environment: 'PRODUCTION',
      purchasedAt: new Date(Date.UTC(2026, 0, day)),
    }) as unknown as RevenueCatPurchase;

  function setup() {
    const db = new FakePrisma();
    const service = new EntitlementService(db as never, { get: () => 'test' } as never);
    db.addUser('u1');
    const run = (userId: string, purchases: RevenueCatPurchase[]) =>
      db.$transaction((tx) => service.reconcilePurchases(tx as never, userId, purchases, NOW));
    return { db, service, run };
  }

  it('grants unknown purchases stacked in purchase order and counts the grants', async () => {
    const { db, run } = setup();

    const result = await run('u1', [
      bought('third', 3),
      bought('first', 1),
      bought('dup', 2, 'nope'),
    ]);

    expect(result).toEqual({ granted: 2, moved: 0 });
    const rows = db.rows('u1').sort((a, b) => a.startDate - b.startDate);
    expect(rows.map((r) => r.storeTransactionId)).toEqual(['first', 'third']);
  });

  it('stops at the first failure: nothing is written, no pass after it is granted', async () => {
    const { db } = setup();
    db.addUser('u9');
    db.addSubscription({
      userId: 'u9',
      storeTransactionId: 'owned',
      tier: 'MONTHLY',
      startDate: NOW,
      endDate: new Date(NOW.getTime() + 86_400_000),
      totalDays: 30,
      remainingDays: 1,
      store: 'APP_STORE',
      productId: 'premium_1m',
    });
    const writes = jest.spyOn(db.subscription, 'createMany');
    const raw = jest.spyOn(db, '$executeRaw');
    // only u1 is locked: the pass of u9 cannot be moved
    const deps = { locks: { held: () => new Set(['u1']) }, logger: { warn: jest.fn() } };

    await expect(
      db.$transaction((tx) =>
        reconcileRows(
          tx as never,
          deps as never,
          'u1',
          [bought('owned', 1), bought('after', 2)],
          NOW
        )
      )
    ).rejects.toThrow(PurchaseOwnerChangedError);

    expect(writes).not.toHaveBeenCalled();
    expect(raw).not.toHaveBeenCalled();
    expect(db.rows().map((r) => r.storeTransactionId)).toEqual(['owned']);
    expect(db.events.size).toBe(0);
  });

  it('reads the batch AFTER both lock steps (a refund committed before them is seen)', async () => {
    const { db, run } = setup();
    const log: string[] = [];
    const queryRaw = db.$queryRaw;
    db.$queryRaw = (...args: unknown[]) =>
      asPromise(() => {
        log.push('lock');
        return queryRaw(...args);
      });
    const rowsMany = db.subscription.findMany;
    db.subscription.findMany = (args: { where?: Record<string, unknown>; select?: unknown } = {}) =>
      asPromise(() => {
        // The lock steps read the ledger with a `select`; the prefetch of the purchased rows has none.
        const prefetchRows = args.where && 'storeTransactionId' in args.where && !args.select;
        log.push(
          args.where && 'userId' in args.where
            ? 'prefetch:live'
            : prefetchRows
              ? 'prefetch:rows'
              : 'read:ledger'
        );
        return rowsMany(args);
      });
    const eventsMany = db.paymentWebhookEvent.findMany;
    db.paymentWebhookEvent.findMany = (args: { where?: Record<string, unknown> } = {}) =>
      asPromise(() => {
        log.push('prefetch:markers');
        return eventsMany(args);
      });

    await run('u1', [bought('a', 1)]);

    const lastLock = log.lastIndexOf('lock');
    expect(log.indexOf('prefetch:rows')).toBeGreaterThan(lastLock);
    expect(log.indexOf('prefetch:live')).toBeGreaterThan(lastLock);
    expect(log.indexOf('prefetch:markers')).toBeGreaterThan(lastLock);
    expect(log.filter((entry) => entry === 'prefetch:markers')).toHaveLength(1);
  });

  it('does not grant a purchase whose refund marker is committed while we wait for the advisory lock', async () => {
    const { db, run } = setup();
    const original = db.$queryRaw;
    db.$queryRaw = (...args: unknown[]) =>
      asPromise(() => {
        if (((args[0] as readonly string[]) ?? []).join('?').includes('pg_advisory_xact_lock')) {
          const id = pendingRefundKey('a');
          db.events.set(id, { id, type: 'PENDING_REFUND', appUserId: null });
        }
        return original(...args);
      });

    const result = await run('u1', [bought('a', 1), bought('b', 2)]);

    expect(result).toEqual({ granted: 1, moved: 0 });
    expect(db.rows().map((r) => r.storeTransactionId)).toEqual(['b']);
  });

  it('writes in a fixed number of statements however many purchases are restored', async () => {
    const { db, run } = setup();
    const createMany = jest.spyOn(db.subscription, 'createMany');
    const markers = jest.spyOn(db.paymentWebhookEvent, 'createMany');
    const create = jest.spyOn(db.subscription, 'create');
    const executeRaw = jest.spyOn(db, '$executeRaw');
    const purchases = Array.from({ length: 12 }, (_, i) => bought(`t${i}`, i + 1));

    const result = await run('u1', purchases);

    expect(result.granted).toBe(12);
    expect(createMany).toHaveBeenCalledTimes(1);
    expect(markers).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled();
    expect(executeRaw).toHaveBeenCalledTimes(1); // the user aggregate; no row needed an update
  });

  it('creates a transaction id given twice once (one row, one marker)', async () => {
    const { db, run } = setup();

    const result = await run('u1', [bought('a', 1), bought('a', 2)]);

    expect(result).toEqual({ granted: 1, moved: 0 });
    expect(db.rows()).toHaveLength(1);
    expect(db.events.size).toBe(1);
  });

  it('gives new rows strictly increasing creation times in purchase order, after existing rows', async () => {
    const { db, run } = setup();
    db.addSubscription({
      userId: 'u1',
      storeTransactionId: 'old',
      tier: 'MONTHLY',
      startDate: NOW,
      endDate: new Date(NOW.getTime() + 5 * 86_400_000),
      totalDays: 30,
      remainingDays: 5,
      store: 'APP_STORE',
      productId: 'premium_1m',
      createdAt: new Date(Date.now() + 60_000), // newer than the wall clock: still goes last
    });

    await run('u1', [bought('c', 3), bought('a', 1), bought('b', 2)]);

    const created = db.rows().sort((x, y) => x.createdAt - y.createdAt);
    expect(created.map((r) => r.storeTransactionId)).toEqual(['old', 'a', 'b', 'c']);
    const times = created.map((r) => r.createdAt.getTime());
    expect(times[1]! - times[0]!).toBeGreaterThan(0);
    expect(times[2]! - times[1]!).toBe(1);
    expect(times[3]! - times[2]!).toBe(1);
    expect(new Set(db.rows().map((r) => r.id)).size).toBe(4);
  });

  it('updates only the users it re-laid: an untouched owner and an untouched receiver keep their aggregate', async () => {
    const { db, run } = setup();
    db.addUser('u2', {
      subscriptionTier: 'QUARTERLY',
      subscriptionExpires: new Date('2031-01-01'),
    });
    db.users.get('u1')!.subscriptionTier = 'WEEKLY'; // stale on purpose: reconcile must not repair it
    db.addSubscription({
      userId: 'u2',
      storeTransactionId: 'spent',
      tier: 'MONTHLY',
      status: 'EXPIRED',
      startDate: NOW,
      endDate: NOW,
      totalDays: 30,
      remainingDays: 0,
      store: 'APP_STORE',
      productId: 'premium_1m',
    });
    const executeRaw = jest.spyOn(db, '$executeRaw');
    const userUpdate = jest.spyOn(db.user, 'update');

    // the spent pass moves u2 -> u1 (no time left: owner change only), nothing is re-laid
    const result = await run('u1', [bought('spent', 1)]);

    expect(result).toEqual({ granted: 0, moved: 1 });
    expect(db.rows()[0]!.userId).toBe('u1');
    expect(executeRaw.mock.calls.filter((c) => String(c[0]).includes('UPDATE users'))).toHaveLength(
      0
    );
    expect(userUpdate).not.toHaveBeenCalled();
    expect(db.users.get('u1')!.subscriptionTier).toBe('WEEKLY');
    expect(db.users.get('u2')!.subscriptionTier).toBe('QUARTERLY');
  });

  it('makes no query at all for an empty purchase list', async () => {
    const { db, run } = setup();
    const findMany = jest.spyOn(db.subscription, 'findMany');
    const events = jest.spyOn(db.paymentWebhookEvent, 'findMany');

    await expect(run('u1', [])).resolves.toEqual({ granted: 0, moved: 0 });

    expect(events).not.toHaveBeenCalled();
    expect(findMany.mock.calls.every((c) => JSON.stringify(c[0]).includes('"in":[]'))).toBe(true);
  });
});
