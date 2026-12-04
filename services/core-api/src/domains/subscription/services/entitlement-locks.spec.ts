import { compareIds, EntitlementLocks } from './entitlement-locks';
import type { EntitlementTx } from './entitlement.types';
import { PurchaseOwnerChangedError } from './entitlement.types';

/** A tx whose row locks finish out of call order unless the caller waits for each one. */
function lockingTx() {
  const events: string[] = [];
  const $queryRaw = jest.fn(async (_sql: TemplateStringsArray, id: string) => {
    events.push(`start:${id}`);
    await new Promise((done) => setImmediate(done));
    events.push(`end:${id}`);
    return [{ id }];
  });
  return { tx: { $queryRaw } as unknown as EntitlementTx, events, $queryRaw };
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
  it('locks each user once, one at a time, in code-unit order', async () => {
    const locks = new EntitlementLocks();
    const { tx, events } = lockingTx();

    await locks.lockUsers(tx, ['c', 'a', 'B', 'a']);

    expect(events).toEqual(['start:B', 'end:B', 'start:a', 'end:a', 'start:c', 'end:c']);
    expect([...locks.held(tx)]).toEqual(['B', 'a', 'c']);
  });

  it('skips users the transaction already holds', async () => {
    const locks = new EntitlementLocks();
    const { tx, $queryRaw } = lockingTx();
    await locks.lockUsers(tx, ['a']);

    await locks.lockUsers(tx, ['a', 'b']);

    expect($queryRaw.mock.calls.map((call) => call[1])).toEqual(['a', 'b']);
  });

  it('locks the users below the held ones, then refuses one that would break the order', async () => {
    const locks = new EntitlementLocks();
    const { tx, $queryRaw } = lockingTx();
    await locks.lockUsers(tx, ['m']);

    await expect(locks.lockUsers(tx, ['z', 'b'])).rejects.toBeInstanceOf(PurchaseOwnerChangedError);
    // 'b' < 'm' breaks the global order, so nothing is locked; 'z' was never reached.
    expect($queryRaw.mock.calls.map((call) => call[1])).toEqual(['m']);
  });

  it('keeps holds per transaction', async () => {
    const locks = new EntitlementLocks();
    const first = lockingTx();
    const second = lockingTx();
    await locks.lockUsers(first.tx, ['z']);

    await locks.lockUsers(second.tx, ['a']);

    expect([...locks.held(second.tx)]).toEqual(['a']);
  });
});
