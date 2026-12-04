/**
 * Equivalence proof on a real PostgreSQL: the planned-batch reconcile (src/) leaves exactly the
 * ledger the one-at-a-time reconcile of commit 3af8dbd (legacy/) left, for the same seeded data.
 * Each scenario seeds, runs OLD, snapshots, truncates, seeds again, runs NEW, snapshots, and
 * compares layouts (user, status, windows, remaining days, freeze state), ledger rows, markers
 * and every user's tier and expiry. The normalisations are documented in snapshot().
 */

import { describeDb, type IntegrationDb } from './db';
import {
  NOW,
  runNew,
  runOld,
  seed,
  snapshot,
  uid,
  type PurchaseSpec,
  type RowSpec,
  type Spec,
} from './equivalence-harness';
import { randomSpec } from './equivalence-random';

type Row = Partial<RowSpec> & Pick<RowSpec, 'id' | 'user' | 'txn' | 'status' | 'created'>;
const row = (r: Row): RowSpec => ({ startDay: 0, remDays: 30, ...r });
const buy = (txn: string, day = 0, product: PurchaseSpec['product'] = 'premium_1m') => ({
  txn,
  product,
  day,
});

describeDb(
  'reconcile equivalence: planned batch vs one at a time (real PostgreSQL)',
  (db: IntegrationDb) => {
    async function both(spec: Spec) {
      await seed(db, spec);
      const oldCounts = await runOld(db, spec);
      const old = await snapshot(db, spec);
      await db.clean();
      await seed(db, spec);
      const newCounts = await runNew(db, spec);
      const neu = await snapshot(db, spec);
      expect(newCounts).toEqual(oldCounts);
      expect(neu).toEqual(old);
      return { counts: newCounts, snap: neu };
    }

    const win = (snap: Awaited<ReturnType<typeof both>>['snap'], txn: string) => {
      const r = snap.ledger[txn]!;
      return [r.userId, r.status, r.startDate, r.endDate];
    };
    const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();

    it('stacked passes: three restored purchases are laid after the receivers live passes in purchase order', async () => {
      const { counts, snap } = await both({
        users: [{ id: 2 }],
        rows: [
          row({
            id: 1,
            user: 2,
            txn: 'own1',
            status: 'ACTIVE',
            startDay: 0,
            remDays: 12,
            created: 1,
          }),
          row({
            id: 2,
            user: 2,
            txn: 'own2',
            status: 'ACTIVE',
            startDay: 12,
            remDays: 30,
            created: 2,
          }),
        ],
        markers: [],
        target: 2,
        purchases: [buy('n1', -5, 'premium_3m'), buy('n2', -9), buy('n3', -2)],
      });

      expect(counts).toEqual({ granted: 3, moved: 0 });
      expect(snap.createdOrder).toEqual(['n2', 'n1', 'n3']); // by purchase time
      expect(win(snap, 'n2')).toEqual([uid(2), 'ACTIVE', day(42), day(72)]);
      expect(snap.users).toEqual([{ id: uid(2), tier: 'MONTHLY', expires: day(72 + 90 + 30) }]);
    });

    it('a refund before the grant (marker) is never granted; a refund after it (row) stays refunded', async () => {
      const { counts, snap } = await both({
        users: [{ id: 2 }],
        rows: [
          row({ id: 1, user: 2, txn: 'refAfter', status: 'REFUNDED', remDays: 0, created: 1 }),
        ],
        markers: [
          { id: 'refund:refBefore', type: 'PENDING_REFUND' },
          { id: 'txn:grantedBefore', type: 'STORE_TRANSACTION' },
        ],
        target: 2,
        purchases: [
          buy('refBefore', 1),
          buy('refAfter', 2),
          buy('grantedBefore', 3),
          buy('good', 4),
        ],
      });

      expect(counts).toEqual({ granted: 1, moved: 0 });
      expect(Object.keys(snap.ledger).sort()).toEqual(['good', 'refAfter']);
      expect(snap.markers.map((m) => m.id)).toContain('txn:good');
    });

    it('duplicate transaction ids: one row and one marker per transaction', async () => {
      const { counts, snap } = await both({
        users: [{ id: 2 }],
        rows: [row({ id: 1, user: 2, txn: 'own1', status: 'ACTIVE', remDays: 5, created: 1 })],
        markers: [],
        target: 2,
        purchases: [
          buy('a', 1),
          buy('a', 2),
          buy('b', 3),
          buy('a', 4),
          buy('own1', 5),
          buy('own1', 6),
        ],
      });

      expect(counts).toEqual({ granted: 2, moved: 0 });
      expect(snap.createdOrder).toEqual(['a', 'b']);
    });

    it('multiple owners with moves: active, paused and a fresh grant in one restore', async () => {
      const { counts, snap } = await both({
        users: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }],
        rows: [
          row({
            id: 1,
            user: 1,
            txn: 'A1',
            status: 'ACTIVE',
            startDay: 0,
            remDays: 10,
            created: 1,
          }),
          row({
            id: 2,
            user: 1,
            txn: 'A2',
            status: 'ACTIVE',
            startDay: 10,
            remDays: 20,
            created: 2,
          }),
          row({ id: 3, user: 3, txn: 'B1', status: 'ACTIVE', startDay: 0, remDays: 7, created: 3 }),
          row({
            id: 4,
            user: 4,
            txn: 'C1',
            status: 'FROZEN',
            startDay: -2,
            frozenDay: -2,
            remDays: 5,
            created: 4,
          }),
          row({
            id: 5,
            user: 4,
            txn: 'C2',
            status: 'FROZEN',
            startDay: 3,
            frozenDay: -2,
            remDays: 8,
            created: 5,
          }),
          row({ id: 6, user: 2, txn: 'T1', status: 'ACTIVE', startDay: 0, remDays: 3, created: 6 }),
        ],
        markers: [],
        target: 2,
        purchases: [buy('A1', 1), buy('B1', 2), buy('C1', 3), buy('N', 4)],
      });

      expect(counts).toEqual({ granted: 1, moved: 3 });
      expect(snap.ledger['A1']!.userId).toBe(uid(2));
      expect(snap.users.find((u) => u.id === uid(4))).toMatchObject({
        tier: 'MONTHLY',
        expires: null,
      });
      expect(snap.users.find((u) => u.id === uid(3))).toMatchObject({
        tier: 'FREE',
        expires: null,
      });
    });

    it('a reclaim (revoked by a transfer, banked time) and a revoked pass of another user', async () => {
      const { counts, snap } = await both({
        users: [{ id: 1 }, { id: 2 }],
        rows: [
          row({ id: 1, user: 2, txn: 'rec', status: 'EXPIRED', remDays: 12, created: 1 }),
          row({ id: 2, user: 1, txn: 'rec2', status: 'EXPIRED', remDays: 6, created: 2 }),
          row({ id: 3, user: 1, txn: 'L', status: 'ACTIVE', remDays: 9, created: 3 }),
          row({ id: 4, user: 2, txn: 'gone', status: 'EXPIRED', remDays: 0, created: 4 }),
        ],
        markers: [],
        target: 2,
        purchases: [buy('rec', 1), buy('rec2', 2), buy('gone', 3)],
      });

      expect(counts).toEqual({ granted: 0, moved: 2 });
      expect(snap.ledger['rec']).toMatchObject({ status: 'ACTIVE', userId: uid(2) });
      expect(snap.ledger['gone']).toMatchObject({ status: 'EXPIRED' });
    });

    it('a paused receiver and a paused sender', async () => {
      const { counts, snap } = await both({
        users: [{ id: 1 }, { id: 2 }],
        rows: [
          row({
            id: 1,
            user: 2,
            txn: 'F1',
            status: 'FROZEN',
            startDay: -3,
            frozenDay: -3,
            remDays: 10,
            created: 1,
          }),
          row({
            id: 2,
            user: 1,
            txn: 'S',
            status: 'FROZEN',
            startDay: -6,
            frozenDay: -6,
            remDays: 4,
            created: 2,
          }),
          row({
            id: 3,
            user: 1,
            txn: 'S2',
            status: 'FROZEN',
            startDay: -2,
            frozenDay: -6,
            remDays: 20,
            created: 3,
          }),
        ],
        markers: [],
        target: 2,
        purchases: [buy('S', 1), buy('fresh', 2)],
      });

      expect(counts).toEqual({ granted: 1, moved: 1 });
      expect(snap.ledger['fresh']).toMatchObject({ status: 'FROZEN', isFrozen: true });
      expect(snap.users.find((u) => u.id === uid(2))?.expires).toBeNull();
    });

    it('an unknown product is skipped, the rest is granted', async () => {
      const { counts, snap } = await both({
        users: [{ id: 2 }],
        rows: [],
        markers: [],
        target: 2,
        purchases: [buy('gold', 1, 'gold_forever'), buy('ok', 2)],
      });

      expect(counts).toEqual({ granted: 1, moved: 0 });
      expect(Object.keys(snap.ledger)).toEqual(['ok']);
    });

    it('a missing target user: the pass is revoked (still counted as moved), nothing is granted', async () => {
      const { counts, snap } = await both({
        users: [{ id: 1 }],
        rows: [row({ id: 1, user: 1, txn: 'A', status: 'ACTIVE', remDays: 10, created: 1 })],
        markers: [],
        target: 2,
        purchases: [buy('A', 1), buy('A', 2), buy('new', 3)],
      });

      expect(counts).toEqual({ granted: 0, moved: 2 }); // the duplicate counts twice in both
      expect(snap.ledger['A']).toMatchObject({
        userId: uid(1),
        status: 'EXPIRED',
        remainingDays: 10,
      });
      expect(snap.users).toEqual([{ id: uid(1), tier: 'FREE', expires: null }]);
    });

    it('a locked but untouched owner keeps its stale aggregate (no silent repair), the receiver too', async () => {
      const { snap } = await both({
        users: [
          { id: 1, staleTier: 'WEEKLY' },
          { id: 2, staleTier: 'MONTHLY' },
        ],
        rows: [
          row({ id: 1, user: 1, txn: 'x', status: 'REFUNDED', remDays: 0, created: 1 }),
          row({ id: 2, user: 1, txn: 'spent', status: 'EXPIRED', remDays: 0, created: 2 }),
        ],
        markers: [],
        target: 2,
        purchases: [buy('x', 1), buy('spent', 2)],
      });

      expect(snap.users.map((u) => u.tier)).toEqual(['WEEKLY', 'MONTHLY']);
      expect(snap.ledger['spent']).toMatchObject({ userId: uid(2), status: 'EXPIRED' });
    });

    it('a live pass of the receiver that ran out is expired when the layout is re-laid', async () => {
      const { snap } = await both({
        users: [{ id: 2 }],
        rows: [
          row({
            id: 1,
            user: 2,
            txn: 'old',
            status: 'ACTIVE',
            startDay: -40,
            remDays: 30,
            created: 1,
          }),
        ],
        markers: [],
        target: 2,
        purchases: [buy('new', 1)],
      });

      expect(snap.ledger['old']).toMatchObject({ status: 'EXPIRED', remainingDays: 0 });
    });

    it('createdAt ties: the new path is deterministic in purchase order; the old order is random but the passes are the same set', async () => {
      const spec: Spec = {
        users: [{ id: 2 }],
        rows: [],
        markers: [],
        target: 2,
        purchases: ['t0', 't1', 't2', 't3', 't4', 't5'].map((t) => buy(t, 1)),
      };
      // OLD without the created_at stamp: its inserts may share a millisecond (order = random uuid).
      await seed(db, spec);
      await runOld(db, spec, { stampCreatedAt: false });
      const old = await snapshot(db, spec);
      await db.clean();
      await seed(db, spec);
      await runNew(db, spec);
      const neu = await snapshot(db, spec);

      const windows = (s: typeof old) =>
        Object.values(s.ledger)
          .map((r) => [r.status, r.startDate, r.endDate, r.tier, r.remainingDays].join('|'))
          .sort();
      expect(windows(neu)).toEqual(windows(old)); // same set of laid passes (same product length)
      expect(neu.users).toEqual(old.users);
      expect(neu.markers).toEqual(old.markers);
      expect(Object.keys(neu.ledger).sort()).toEqual(Object.keys(old.ledger).sort());
      // NEW: purchase order, strictly increasing: t_i occupies the i-th 30 day window.
      expect(neu.createdOrder).toEqual(['t0', 't1', 't2', 't3', 't4', 't5']);
      ['t0', 't1', 't2', 't3', 't4', 't5'].forEach((t, i) => {
        expect(win(neu, t)).toEqual([uid(2), 'ACTIVE', day(i * 30), day((i + 1) * 30)]);
      });
    });

    it('is repeatable: the second restore of the same purchases is a no-op in both', async () => {
      const spec: Spec = {
        users: [{ id: 2 }],
        rows: [],
        markers: [],
        target: 2,
        purchases: [buy('a', 1), buy('b', 2)],
      };
      await seed(db, spec);
      await runNew(db, spec);
      const first = await snapshot(db, spec);
      await expect(runNew(db, spec)).resolves.toEqual({ granted: 0, moved: 0 });
      expect(await snapshot(db, spec)).toEqual(first);
    });

    it.each(Array.from({ length: 60 }, (_, i) => i + 1))(
      'random scenario %i: layouts, ledger, markers and users are identical',
      async (seedNumber) => {
        await both(randomSpec(seedNumber));
      }
    );
  }
);
