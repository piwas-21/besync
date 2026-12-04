import { compareIds, EntitlementLocks } from './entitlement-locks';
import { pendingRefundKey } from './entitlement-markers';
import type { EntitlementTx } from './entitlement.types';
import { PurchaseOwnerChangedError } from './entitlement.types';

/** A tx that records each raw statement with its first bound value. */
function recordingTx() {
  const $queryRaw = jest.fn<Promise<unknown[]>, [TemplateStringsArray, unknown]>(() =>
    Promise.resolve([])
  );
  return { tx: { $queryRaw } as unknown as EntitlementTx, $queryRaw };
}

describe('compareIds', () => {
  it('orders ids by code unit, like the held-lock check in lockUsers', () => {
    const ids = [
      'b1d0a1e2-0000-4000-8000-000000000002',
      'B1d0a1e2-0000-4000-8000-000000000003',
      'a1d0a1e2-0000-4000-8000-000000000001',
      '01d0a1e2-0000-4000-8000-000000000000',
    ];

    const sorted = [...ids].sort(compareIds);

    expect(sorted).toEqual([
      '01d0a1e2-0000-4000-8000-000000000000',
      'B1d0a1e2-0000-4000-8000-000000000003',
      'a1d0a1e2-0000-4000-8000-000000000001',
      'b1d0a1e2-0000-4000-8000-000000000002',
    ]);
    for (let i = 1; i < sorted.length; i += 1) {
      expect(sorted[i - 1]! < sorted[i]!).toBe(true);
    }
  });

  it('returns 0 for equal ids', () => {
    expect(compareIds('x', 'x')).toBe(0);
  });
});

describe('EntitlementLocks.lockUsers', () => {
  it('locks all users in one statement, sorted and distinct (code-unit order)', async () => {
    const locks = new EntitlementLocks();
    const { tx, $queryRaw } = recordingTx();

    await locks.lockUsers(tx, ['c', 'a', 'B', 'a']);

    expect($queryRaw).toHaveBeenCalledTimes(1);
    expect($queryRaw.mock.calls[0]![0].join('?')).toContain('FOR UPDATE');
    expect($queryRaw.mock.calls[0]![1]).toEqual(['B', 'a', 'c']);
    expect([...locks.held(tx)]).toEqual(['B', 'a', 'c']);
  });

  it('skips users the transaction already holds', async () => {
    const locks = new EntitlementLocks();
    const { tx, $queryRaw } = recordingTx();
    await locks.lockUsers(tx, ['a']);

    await locks.lockUsers(tx, ['a', 'b']);

    expect($queryRaw.mock.calls.map((call) => call[1])).toEqual([['a'], ['b']]);
  });

  it('runs no statement when everything is held already or the list is empty', async () => {
    const locks = new EntitlementLocks();
    const { tx, $queryRaw } = recordingTx();
    await locks.lockUsers(tx, ['a']);

    await locks.lockUsers(tx, ['a']);
    await locks.lockUsers(tx, []);

    expect($queryRaw).toHaveBeenCalledTimes(1);
  });

  it('refuses a user that would break the order before locking anything', async () => {
    const locks = new EntitlementLocks();
    const { tx, $queryRaw } = recordingTx();
    await locks.lockUsers(tx, ['m']);

    await expect(locks.lockUsers(tx, ['z', 'b'])).rejects.toBeInstanceOf(PurchaseOwnerChangedError);
    // 'b' < 'm' breaks the global order, so not even 'z' is locked.
    expect($queryRaw.mock.calls.map((call) => call[1])).toEqual([['m']]);
    expect([...locks.held(tx)]).toEqual(['m']);
  });

  it('keeps holds per transaction', async () => {
    const locks = new EntitlementLocks();
    const first = recordingTx();
    const second = recordingTx();
    await locks.lockUsers(first.tx, ['z']);

    await locks.lockUsers(second.tx, ['a']);

    expect([...locks.held(second.tx)]).toEqual(['a']);
  });
});

describe('EntitlementLocks.lockTransactions', () => {
  it('takes the advisory locks of all not yet held keys in one statement', async () => {
    const locks = new EntitlementLocks();
    const { tx, $queryRaw } = recordingTx();
    await locks.lockTransaction(tx, 'held');
    $queryRaw.mockClear();

    await locks.lockTransactions(tx, ['b', 'a', 'held', 'a']);

    expect($queryRaw).toHaveBeenCalledTimes(1);
    expect($queryRaw.mock.calls[0]![0].join('?')).toContain('pg_advisory_xact_lock');
    expect($queryRaw.mock.calls[0]![1]).toEqual([pendingRefundKey('b'), pendingRefundKey('a')]);
  });

  it('records the keys as held, so lockTransaction and a repeat make no further statement', async () => {
    const locks = new EntitlementLocks();
    const { tx, $queryRaw } = recordingTx();

    await locks.lockTransactions(tx, ['a', 'b']);
    await locks.lockTransaction(tx, 'a');
    await locks.lockTransactions(tx, ['b', 'a']);
    await locks.lockTransactions(tx, []);

    expect($queryRaw).toHaveBeenCalledTimes(1);
  });
});
