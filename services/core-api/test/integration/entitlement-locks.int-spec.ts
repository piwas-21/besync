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

  it('takes the locks in hashtext order: the key with the smaller hash is held while waiting for the larger', async () => {
    const { small, large } = await pairWithOppositeOrders();
    const [textFirst, textSecond] = [pendingRefundKey(small), pendingRefundKey(large)];
    const hash = await hashes([textFirst, textSecond]);
    expect(textFirst < textSecond).toBe(true);
    // The text order and the hash order are opposite: the lock order is the hash order.
    expect(hash.get(textFirst)!).toBeGreaterThan(hash.get(textSecond)!);
    const [lowHash, highHash] = [textSecond, textFirst];

    const holder = await db.client();
    const observer = await db.client();
    await holder.query('BEGIN');
    await holder.query('SELECT pg_advisory_xact_lock(hashtext($1))', [highHash]);

    const y = startLocking([small, large]);
    const ypid = await y.pidKnown;
    await waitFor('lockTransactions to wait for the key with the larger hash', () =>
      advisoryHeldBy(observer, ypid, highHash, false)
    );

    // pg_locks: Y holds the smaller hash (granted) and waits for the larger one (not granted).
    expect(await advisoryHeldBy(observer, ypid, lowHash, true)).toBe(true);
    expect(await advisoryHeldBy(observer, ypid, highHash, true)).toBe(false);
    // And a third connection cannot get the smaller hash.
    expect(await tryLock(observer, lowHash)).toBe(false);

    await holder.query('COMMIT');
    y.release();
    await expect(y.done).resolves.toBe('locked');
    expect(await tryLock(observer, lowHash)).toBe(true); // released with the transaction
  });

  it('takes many keys in the order the database computes: ORDER BY hashtext(k), k COLLATE "C"', async () => {
    // Includes "Tx-b" / "tx-a": the order is the hash order, not any text collation.
    const ids = ['Tx-b', 'tx-a', ...Array.from({ length: 6 }, (_, i) => `many-${i}`)];
    const keys = ids.map(pendingRefundKey);
    const observer = await db.client();
    const { rows } = await observer.query<{ k: string }>(
      'SELECT k FROM unnest($1::text[]) AS t(k) ORDER BY hashtext(k), k COLLATE "C"',
      [keys]
    );
    const expected = rows.map((r) => r.k);
    const hash = await hashes(keys);
    expect(new Set(hash.values()).size).toBe(keys.length); // distinct locks, so the wait is exact
    const [held, ...later] = expected.slice(4);

    const holder = await db.client();
    await holder.query('BEGIN');
    await holder.query('SELECT pg_advisory_xact_lock(hashtext($1))', [held]);

    const y = startLocking([...ids].reverse());
    const ypid = await y.pidKnown;
    await waitFor('lockTransactions to wait for the fifth key in lock order', () =>
      advisoryHeldBy(observer, ypid, held!, false)
    );

    for (const key of expected.slice(0, 4)) {
      expect(await advisoryHeldBy(observer, ypid, key, true)).toBe(true);
    }
    for (const key of later) {
      expect(await advisoryHeldBy(observer, ypid, key, true)).toBe(false);
    }

    await holder.query('COMMIT');
    y.release();
    await expect(y.done).resolves.toBe('locked');
  });

  it('breaks a tie between keys with the same hash by byte order, and never deadlocks on it', async () => {
    const observer = await db.client();
    // hashtext is 32 bits, so 300k candidates collide with near certainty.
    const { rows } = await observer.query<{ ks: string[] }>(
      `SELECT array_agg(k ORDER BY k COLLATE "C") AS ks
         FROM (SELECT 'refund:tie-' || g AS k FROM generate_series(1, 300000) AS g) AS c
        GROUP BY hashtext(k) HAVING count(*) > 1 LIMIT 1`
    );
    const [first, second] = rows[0]!.ks.slice(0, 2).map((k) => k.slice('refund:'.length));
    expect(first).toBeDefined();
    const [low, high] = [pendingRefundKey(first!), pendingRefundKey(second!)];
    const { rows: ordered } = await observer.query<{ k: string }>(
      'SELECT k FROM unnest($1::text[]) AS t(k) ORDER BY hashtext(k), k COLLATE "C"',
      [[high, low]]
    );
    expect(ordered.map((r) => r.k)).toEqual([low, high].sort(byCodeUnit));

    const run = (input: string[]) =>
      db.prisma.$transaction(async (tx) => {
        await locks.lockTransactions(asTx(tx), input);
        await sleep(15);
        return 'ok';
      }, TX_OPTIONS);
    await expect(Promise.all([run([first!, second!]), run([second!, first!])])).resolves.toEqual([
      'ok',
      'ok',
    ]);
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
