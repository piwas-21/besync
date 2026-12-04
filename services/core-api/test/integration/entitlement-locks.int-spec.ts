/**
 * EntitlementLocks against a real PostgreSQL: the set-based lock statements must take their
 * locks in the documented order, which only a real LockRows / advisory call can show.
 */

import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { byCodeUnit } from '../../src/common/ordering/code-unit-order';
import {
  compareIds,
  EntitlementLocks,
} from '../../src/domains/subscription/services/entitlement-locks';
import { pendingRefundKey } from '../../src/domains/subscription/services/entitlement-markers';
import type { EntitlementTx } from '../../src/domains/subscription/services/entitlement.types';
import { PurchaseOwnerChangedError } from '../../src/domains/subscription/services/entitlement.types';
import { describeDb, insertUser, waitFor, type IntegrationDb } from './db';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const C = '00000000-0000-4000-8000-00000000000c';
const TX_OPTIONS = { timeout: 30_000, maxWait: 10_000 };

const asTx = (tx: unknown) => tx as EntitlementTx;
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

describeDb('EntitlementLocks.lockUsers (real PostgreSQL)', (db: IntegrationDb) => {
  const locks = new EntitlementLocks();

  /** True once some backend (other than the caller) is blocked in a row lock wait. */
  const someoneWaitsForRowLock = async (observer: Client) => {
    const { rows } = await observer.query(
      `SELECT 1 FROM pg_stat_activity
        WHERE wait_event_type = 'Lock' AND wait_event = 'transactionid'
          AND pid <> pg_backend_pid()`
    );
    return rows.length > 0;
  };

  it('orders uuids in PostgreSQL exactly like compareIds orders canonical lowercase uuids', async () => {
    const ids = Array.from({ length: 200 }, () => randomUUID());
    // Edge cases: digits against letters in the first and the last position, and nil-like ids.
    ids.push(
      '00000000-0000-0000-0000-000000000000',
      '0fffffff-ffff-4fff-8fff-ffffffffffff',
      'a0000000-0000-4000-8000-000000000000',
      '9fffffff-ffff-4fff-8fff-ffffffffffff',
      'ffffffff-ffff-4fff-8fff-ffffffffffff'
    );
    const observer = await db.client();

    const { rows } = await observer.query<{ id: string }>(
      'SELECT id::text AS id FROM unnest($1::uuid[]) AS t(id) ORDER BY id',
      [ids]
    );

    expect(rows.map((r) => r.id)).toEqual([...new Set(ids)].sort(compareIds));
  });

  it('locks the rows in id order: the lowest id is already held while the call waits for a higher one', async () => {
    await Promise.all([insertUser(db, A), insertUser(db, B)]);
    const holder = await db.client();
    const observer = await db.client();
    await holder.query('BEGIN');
    await holder.query('SELECT id FROM users WHERE id = $1::uuid FOR UPDATE', [B]);

    // Y asks for [B, A] with A < B: it must take A, then wait for B (held by `holder`).
    const waiting = db.prisma.$transaction(async (tx) => {
      await locks.lockUsers(asTx(tx), [B, A]);
      return 'locked';
    }, TX_OPTIONS);
    await waitFor('lockUsers to block on user B', () => someoneWaitsForRowLock(observer));

    await observer.query('BEGIN');
    await expect(
      observer.query('SELECT id FROM users WHERE id = $1::uuid FOR UPDATE NOWAIT', [A])
    ).rejects.toMatchObject({ code: '55P03' }); // lock_not_available: A was taken before B
    await observer.query('ROLLBACK');

    await holder.query('COMMIT');
    await expect(waiting).resolves.toBe('locked');
  });

  it.each(Array.from({ length: 15 }, (_, i) => i + 1))(
    'two concurrent calls with reversed input sets both finish, no deadlock (round %i)',
    async () => {
      await Promise.all([A, B, C].map((id) => insertUser(db, id)));
      const run = (input: string[]) =>
        db.prisma.$transaction(async (tx) => {
          await locks.lockUsers(asTx(tx), input);
          await sleep(15); // keep the locks while the other calls arrive
          return 'ok';
        }, TX_OPTIONS);

      await expect(
        Promise.all([run([A, B, C]), run([C, B, A]), run([B, C, A]), run([C, A, B])])
      ).resolves.toEqual(['ok', 'ok', 'ok', 'ok']);
    }
  );

  it('refuses a lower id than one already held, before locking anything', async () => {
    await Promise.all([insertUser(db, A), insertUser(db, B), insertUser(db, C)]);
    const observer = await db.client();

    await db.prisma.$transaction(async (tx) => {
      const handle = asTx(tx);
      await locks.lockUsers(handle, [B]);
      await expect(locks.lockUsers(handle, [C, A])).rejects.toBeInstanceOf(
        PurchaseOwnerChangedError
      );
      // C is above B and would have been legal alone, but the whole call is refused.
      await observer.query('BEGIN');
      await expect(
        observer.query('SELECT id FROM users WHERE id = $1::uuid FOR UPDATE NOWAIT', [C])
      ).resolves.toMatchObject({ rowCount: 1 });
      await observer.query('ROLLBACK');
      await expect(
        observer.query('SELECT id FROM users WHERE id = $1::uuid FOR UPDATE NOWAIT', [B])
      ).rejects.toMatchObject({ code: '55P03' });
    }, TX_OPTIONS);
  });
});

describeDb('EntitlementLocks.lockTransactions (real PostgreSQL)', (db: IntegrationDb) => {
  const locks = new EntitlementLocks();

  const hashes = async (keys: string[]) => {
    const observer = await db.client();
    const { rows } = await observer.query<{ k: string; h: number }>(
      'SELECT k, hashtext(k) AS h FROM unnest($1::text[]) AS t(k)',
      [keys]
    );
    return new Map(rows.map((r) => [r.k, r.h]));
  };

  /** Two transaction ids whose key order and hashtext order disagree: the smaller key hashes higher. */
  const pairWithOppositeOrders = async () => {
    const candidates = Array.from({ length: 60 }, (_, i) => `order-probe-${i}`);
    const hash = await hashes(candidates.map(pendingRefundKey));
    for (const a of candidates) {
      for (const b of candidates) {
        const [ka, kb] = [pendingRefundKey(a), pendingRefundKey(b)];
        if (ka < kb && hash.get(ka)! > hash.get(kb)!) return { small: a, large: b };
      }
    }
    throw new Error('no probe pair found');
  };

  /** Advisory locks of the key held by `pid` (granted) or waited for by it. */
  const advisoryHeldBy = async (observer: Client, pid: number, key: string, granted: boolean) => {
    const { rows } = await observer.query(
      `SELECT 1 FROM pg_locks
        WHERE locktype = 'advisory' AND pid = $1 AND granted = $2
          AND ((classid::bigint << 32) | objid::bigint) = hashtext($3)::bigint`,
      [pid, granted, key]
    );
    return rows.length === 1;
  };

  const tryLock = async (observer: Client, key: string) => {
    await observer.query('BEGIN');
    const { rows } = await observer.query<{ got: boolean }>(
      'SELECT pg_try_advisory_xact_lock(hashtext($1)) AS got',
      [key]
    );
    await observer.query('ROLLBACK');
    return rows[0]!.got;
  };

  /** Runs lockTransactions(ids) in a transaction that stays open until `release`; reports its pid. */
  const startLocking = (ids: string[]) => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((done) => (release = done));
    let resolvePid: (pid: number) => void = () => undefined;
    const pidKnown = new Promise<number>((resolve) => (resolvePid = resolve));
    const done = db.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
      resolvePid(rows[0]!.pid);
      await locks.lockTransactions(asTx(tx), ids);
      await gate;
      return 'locked';
    }, TX_OPTIONS);
    return { pidKnown, release, done };
  };

  it('takes the locks in key order, not hash order: the smaller key is held while waiting for the larger', async () => {
    const { small, large } = await pairWithOppositeOrders();
    const [smallKey, largeKey] = [pendingRefundKey(small), pendingRefundKey(large)];
    const hash = await hashes([smallKey, largeKey]);
    expect(smallKey < largeKey).toBe(true);
    expect(hash.get(smallKey)!).toBeGreaterThan(hash.get(largeKey)!); // hash order is the opposite

    const holder = await db.client();
    const observer = await db.client();
    await holder.query('BEGIN');
    await holder.query('SELECT pg_advisory_xact_lock(hashtext($1))', [largeKey]);

    const y = startLocking([large, small]);
    const ypid = await y.pidKnown;
    await waitFor('lockTransactions to wait for the larger key', () =>
      advisoryHeldBy(observer, ypid, largeKey, false)
    );

    // pg_locks: Y holds the smaller key (granted) and waits for the larger one (not granted).
    expect(await advisoryHeldBy(observer, ypid, smallKey, true)).toBe(true);
    expect(await advisoryHeldBy(observer, ypid, largeKey, true)).toBe(false);
    // And a third connection cannot get the smaller key.
    expect(await tryLock(observer, smallKey)).toBe(false);

    await holder.query('COMMIT');
    y.release();
    await expect(y.done).resolves.toBe('locked');
    expect(await tryLock(observer, smallKey)).toBe(true); // released with the transaction
  });

  it('sorts by byte order, not by the database collation: "Tx-b" goes before "tx-a"', async () => {
    const [upper, lower] = ['Tx-b', 'tx-a'];
    expect(byCodeUnit(pendingRefundKey(upper), pendingRefundKey(lower))).toBe(-1);
    const holder = await db.client();
    const observer = await db.client();
    await holder.query('BEGIN');
    await holder.query('SELECT pg_advisory_xact_lock(hashtext($1))', [pendingRefundKey(lower)]);

    const y = startLocking([lower, upper]);
    const ypid = await y.pidKnown;
    await waitFor('lockTransactions to wait for the lowercase key', () =>
      advisoryHeldBy(observer, ypid, pendingRefundKey(lower), false)
    );

    expect(await advisoryHeldBy(observer, ypid, pendingRefundKey(upper), true)).toBe(true);

    await holder.query('COMMIT');
    y.release();
    await expect(y.done).resolves.toBe('locked');
  });

  it('skips keys the transaction already holds, repeats and the single-key call', async () => {
    const holder = await db.client();
    await db.prisma.$transaction(async (tx) => {
      let statements = 0;
      const handle = {
        $queryRaw: (...args: Parameters<typeof tx.$queryRaw>) => {
          statements += 1;
          return tx.$queryRaw(...args);
        },
      } as unknown as EntitlementTx;
      await locks.lockTransaction(handle, 'one');
      await locks.lockTransactions(handle, ['one', 'two', 'two', 'three']);
      await locks.lockTransactions(handle, ['three', 'two']);
      expect(statements).toBe(2); // 'one', then one statement for 'two' and 'three'

      await holder.query('BEGIN');
      const { rows } = await holder.query<{ got: boolean }>(
        'SELECT pg_try_advisory_xact_lock(hashtext(k)) AS got FROM unnest($1::text[]) AS t(k)',
        [['one', 'two', 'three'].map(pendingRefundKey)]
      );
      expect(rows.map((r) => r.got)).toEqual([false, false, false]);
      await holder.query('ROLLBACK');
    }, TX_OPTIONS);
  });

  it.each(Array.from({ length: 15 }, (_, i) => i + 1))(
    'two concurrent calls with reversed key sets both finish, no deadlock (round %i)',
    async () => {
      const ids = ['k1', 'k2', 'k3', 'k4'];
      const run = (input: string[]) =>
        db.prisma.$transaction(async (tx) => {
          await locks.lockTransactions(asTx(tx), input);
          await sleep(15);
          return 'ok';
        }, TX_OPTIONS);

      await expect(
        Promise.all([run(ids), run([...ids].reverse()), run(['k3', 'k1', 'k4', 'k2'])])
      ).resolves.toEqual(['ok', 'ok', 'ok']);
    }
  );
});
