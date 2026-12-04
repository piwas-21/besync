import type { EntitlementLocks } from './entitlement-locks';
import { ledgerTransactionIds, lockUngrantedTransactions } from './entitlement-reconcile';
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
    lockTransaction: jest.fn(async (_tx: EntitlementTx, id: string) => {
      calls.push(`lock:${id}`);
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
  it('locks only transactions without a ledger row, once each, in code-unit order, then re-checks owners', async () => {
    const { tx, findMany } = fakeTx(['tx-known']);
    const { locks, calls } = fakeLocks();

    await lockUngrantedTransactions(tx, locks, [
      purchase('tx-b'),
      purchase('tx-known'),
      purchase('Tx-c'),
      purchase('tx-b'),
    ]);

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(['lock:Tx-c', 'lock:tx-b', 'assert:tx-b,tx-known,Tx-c,tx-b']);
  });

  it('takes no transaction lock when every purchase is already in the ledger', async () => {
    const { tx } = fakeTx(['tx-a', 'tx-b']);
    const { locks, calls } = fakeLocks();

    await lockUngrantedTransactions(tx, locks, [purchase('tx-a'), purchase('tx-b')]);

    expect(calls).toEqual(['assert:tx-a,tx-b']);
  });

  it('still re-checks owners for an empty purchase list without querying the ledger', async () => {
    const { tx, findMany } = fakeTx([]);
    const { locks, calls } = fakeLocks();

    await lockUngrantedTransactions(tx, locks, []);

    expect(findMany).not.toHaveBeenCalled();
    expect(calls).toEqual(['assert:']);
  });
});
