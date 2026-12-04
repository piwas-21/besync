import type { EntitlementLocks } from './entitlement-locks';
import type { ReconcileDeps } from './entitlement-reconcile';
import {
  ledgerTransactionIds,
  lockUngrantedTransactions,
  reconcileRows,
} from './entitlement-reconcile';
import type { EntitlementTx } from './entitlement.types';
import type { RevenueCatPurchase } from './revenuecat.client';

function fakeTx(ledger: readonly string[]) {
  const findMany = jest.fn(async (args: { where: { storeTransactionId: { in: string[] } } }) =>
    ledger
      .filter((id) => args.where.storeTransactionId.in.includes(id))
      .map((storeTransactionId) => ({ storeTransactionId }))
  );
  const findUnique = jest.fn();
  const tx = { subscription: { findMany, findUnique } } as unknown as EntitlementTx;
  return { tx, findMany, findUnique };
}

function fakeLocks() {
  const calls: string[] = [];
  const locks = {
    lockTransactions: jest.fn(async (_tx: EntitlementTx, ids: readonly string[]) => {
      calls.push(`lock:${ids.join(',')}`);
    }),
    assertOwnersLocked: jest.fn(async (_tx: EntitlementTx, ids: readonly string[]) => {
      calls.push(`assert:${ids.join(',')}`);
    }),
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

describe('reconcileRows', () => {
  const NOW = new Date('2026-01-10T00:00:00Z');
  const bought = (transactionId: string, day: number) =>
    ({
      transactionId,
      productId: 'premium_1m',
      store: 'APP_STORE',
      environment: 'PRODUCTION',
      purchasedAt: new Date(Date.UTC(2026, 0, day)),
    }) as unknown as RevenueCatPurchase;

  it('grants unknown purchases one at a time in purchase order and counts the grants', async () => {
    const events: string[] = [];
    const findUnique = jest.fn(async () => null);
    const tx = { subscription: { findUnique } } as unknown as EntitlementTx;
    const grant = jest.fn(
      async (_tx: EntitlementTx, _user: string, input: { transactionId: string }) => {
        events.push(`start:${input.transactionId}`);
        await new Promise((done) => setImmediate(done));
        events.push(`end:${input.transactionId}`);
        return input.transactionId === 'dup' ? 'duplicate' : 'granted';
      }
    );
    const deps = { grant, locks: {}, logger: {} } as unknown as ReconcileDeps;

    const result = await reconcileRows(
      tx,
      deps,
      'u1',
      [bought('third', 3), bought('first', 1), bought('dup', 2)],
      NOW
    );

    expect(events).toEqual([
      'start:first',
      'end:first',
      'start:dup',
      'end:dup',
      'start:third',
      'end:third',
    ]);
    expect(result).toEqual({ granted: 2, moved: 0 });
  });

  it('stops at the first failure and grants nothing after it', async () => {
    const tx = {
      subscription: { findUnique: jest.fn(async () => null) },
    } as unknown as EntitlementTx;
    const grant = jest
      .fn()
      .mockRejectedValueOnce(new Error('ledger busy'))
      .mockResolvedValue('granted');
    const deps = { grant, locks: {}, logger: {} } as unknown as ReconcileDeps;

    await expect(
      reconcileRows(tx, deps, 'u1', [bought('a', 1), bought('b', 2)], NOW)
    ).rejects.toThrow('ledger busy');
    expect(grant).toHaveBeenCalledTimes(1);
  });
});
