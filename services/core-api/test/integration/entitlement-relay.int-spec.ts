/**
 * relay() against a real PostgreSQL: the one set-based UPDATE must write exactly the columns the
 * per-row Prisma updates wrote (windows, remaining days, freeze state, status), set updated_at,
 * leave everything else alone, and give the user aggregate the right tier and expiry.
 */

import { SubscriptionStatus, SubscriptionTier } from '../../prisma/generated/prisma/enums';
import { loadLayout, relay } from '../../src/domains/subscription/services/entitlement-layout';
import type { EntitlementTx } from '../../src/domains/subscription/services/entitlement.types';
import { DAY_MS } from '../../src/domains/subscription/subscription.utils';
import { describeDb, insertUser, type IntegrationDb } from './db';

const USER = '00000000-0000-4000-8000-0000000000a1';
const NOW = new Date('2026-03-10T12:00:00.000Z');
const OLD = new Date('2026-01-01T00:00:00.000Z');
const TX_OPTIONS = { timeout: 30_000, maxWait: 10_000 };

const asTx = (tx: unknown) => tx as EntitlementTx;
const iso = (ms: number) => new Date(ms).toISOString();

describeDb('relay (real PostgreSQL)', (db: IntegrationDb) => {
  /** A live pass of 30 days, created `createdAt`, with stale windows relay must overwrite. */
  const insertPass = (id: string, createdAt: string, extra: Record<string, unknown> = {}) =>
    db.prisma.subscription.create({
      data: {
        id,
        userId: USER,
        tier: SubscriptionTier.MONTHLY,
        startDate: OLD,
        endDate: new Date(OLD.getTime() + 30 * DAY_MS),
        totalDays: 30,
        usedDays: 4,
        remainingDays: 99,
        freezeCount: 2,
        maxFreezes: 5,
        store: 'APP_STORE',
        productId: 'premium_1m',
        storeTransactionId: `tx-${id}`,
        environment: 'SANDBOX',
        status: SubscriptionStatus.ACTIVE,
        autoRenewalEnabled: true,
        amount: '9.99',
        currency: 'USD',
        createdAt: new Date(createdAt),
        updatedAt: OLD,
        ...extra,
      },
    });

  const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const [P1, P2, P3, P4] = [uuid(1), uuid(2), uuid(3), uuid(4)];

  it('active relay: back-to-back windows from now, spent passes expired, user tier and expiry set', async () => {
    await insertUser(db, USER);
    // Purchase order P1, P2, P3, P4. P1: 2.5 days left (window 2026-03-08 .. 03-13).
    await insertPass(P1, '2026-02-01T00:00:00Z', {
      startDate: new Date('2026-03-08T00:00:00Z'),
      endDate: new Date('2026-03-13T00:00:00Z'),
      tier: SubscriptionTier.WEEKLY,
      totalDays: 7,
    });
    // P2: ran out (ended before now).
    await insertPass(P2, '2026-02-02T00:00:00Z', {
      startDate: new Date('2026-02-01T00:00:00Z'),
      endDate: new Date('2026-03-01T00:00:00Z'),
    });
    // P3: not started yet, a full 30 days queued after "now".
    await insertPass(P3, '2026-02-03T00:00:00Z', {
      startDate: new Date('2026-04-01T00:00:00Z'),
      endDate: new Date('2026-05-01T00:00:00Z'),
      tier: SubscriptionTier.QUARTERLY,
    });
    // P4: a different user's pass must not be touched.
    await insertUser(db, uuid(900));
    await insertPass(P4, '2026-02-04T00:00:00Z', { userId: uuid(900) });
    const before = await db.prisma.subscription.findMany({ orderBy: { id: 'asc' } });
    const beforeP4 = before.find((r) => r.id === P4)!;

    const kept = await db.prisma.$transaction(async (tx) => {
      const layout = await loadLayout(asTx(tx), USER, NOW);
      return relay(asTx(tx), USER, layout.passes, layout.frozenAt, NOW);
    }, TX_OPTIONS);

    const p1Rem = 2.5 * DAY_MS; // 2026-03-13T00:00 minus NOW
    const p3Rem = 30 * DAY_MS;
    const p1End = NOW.getTime() + p1Rem;
    const p3End = p1End + p3Rem;

    // kept comes back in plan (purchase) order as full rows with the new values.
    expect(kept.map((r) => r.id)).toEqual([P1, P3]);
    const rows = new Map((await db.prisma.subscription.findMany()).map((row) => [row.id, row]));
    expect(kept[0]).toEqual(rows.get(P1));
    expect(kept[1]).toEqual(rows.get(P3));

    const p1 = rows.get(P1)!;
    expect(p1.startDate.toISOString()).toBe(NOW.toISOString());
    expect(p1.endDate.toISOString()).toBe(iso(p1End));
    expect(p1.remainingDays).toBe(3); // ceil(2.5)
    expect(p1.isFrozen).toBe(false);
    expect(p1.frozenAt).toBeNull();
    expect(p1.status).toBe(SubscriptionStatus.ACTIVE);

    const p3 = rows.get(P3)!;
    expect(p3.startDate.toISOString()).toBe(iso(p1End));
    expect(p3.endDate.toISOString()).toBe(iso(p3End));
    expect(p3.remainingDays).toBe(30);
    expect(p3.isFrozen).toBe(false);
    expect(p3.frozenAt).toBeNull();
    expect(p3.status).toBe(SubscriptionStatus.ACTIVE);

    const p2 = rows.get(P2)!; // the unchanged updateMany path
    expect(p2.status).toBe(SubscriptionStatus.EXPIRED);
    expect(p2.startDate.toISOString()).toBe(NOW.toISOString());
    expect(p2.endDate.toISOString()).toBe(NOW.toISOString());
    expect(p2.remainingDays).toBe(0);

    // updated_at was set by the raw statement, and the columns it must not touch are unchanged.
    for (const id of [P1, P3]) {
      const row = rows.get(id)!;
      const old = before.find((r) => r.id === id)!;
      expect(row.updatedAt.getTime()).toBeGreaterThan(OLD.getTime());
      expect(row.updatedAt.getTime()).toBeLessThanOrEqual(Date.now());
      expect({
        ...row,
        updatedAt: null,
        startDate: null,
        endDate: null,
        remainingDays: null,
      }).toEqual({
        ...old,
        updatedAt: null,
        startDate: null,
        endDate: null,
        remainingDays: null,
      });
    }
    expect(rows.get(P4)).toEqual(beforeP4);

    const user = await db.prisma.user.findUniqueOrThrow({ where: { id: USER } });
    expect(user.subscriptionTier).toBe(SubscriptionTier.QUARTERLY); // tier of the last live pass
    expect(user.subscriptionExpires?.toISOString()).toBe(iso(p3End));
  });

  it('frozen relay: windows start at frozenAt, passes are FROZEN with the freeze stamp, expiry cleared', async () => {
    const frozenAt = new Date('2026-03-05T08:30:00.000Z');
    await insertUser(db, USER, {
      subscriptionTier: 'MONTHLY',
      subscriptionExpires: new Date('2026-04-01T00:00:00Z'),
    });
    await insertPass(P1, '2026-02-01T00:00:00Z', {
      status: SubscriptionStatus.FROZEN,
      isFrozen: true,
      frozenAt,
      startDate: new Date('2026-03-01T00:00:00Z'),
      endDate: new Date('2026-03-11T00:00:00Z'), // 5.65... days after frozenAt
    });
    await insertPass(P2, '2026-02-02T00:00:00Z', {
      status: SubscriptionStatus.FROZEN,
      isFrozen: true,
      frozenAt,
      startDate: new Date('2026-04-01T00:00:00Z'),
      endDate: new Date('2026-04-11T00:00:00Z'), // 10 days
    });
    const p1Rem = new Date('2026-03-11T00:00:00Z').getTime() - frozenAt.getTime();
    const p2Rem = 10 * DAY_MS;

    await db.prisma.$transaction(async (tx) => {
      const layout = await loadLayout(asTx(tx), USER, NOW);
      expect(layout.frozenAt?.toISOString()).toBe(frozenAt.toISOString());
      return relay(asTx(tx), USER, layout.passes, layout.frozenAt, NOW);
    }, TX_OPTIONS);

    const rows = new Map((await db.prisma.subscription.findMany()).map((row) => [row.id, row]));
    const p1 = rows.get(P1)!;
    expect(p1.startDate.toISOString()).toBe(frozenAt.toISOString());
    expect(p1.endDate.toISOString()).toBe(iso(frozenAt.getTime() + p1Rem));
    expect(p1.remainingDays).toBe(Math.ceil(p1Rem / DAY_MS));
    expect(p1.isFrozen).toBe(true);
    expect(p1.frozenAt?.toISOString()).toBe(frozenAt.toISOString());
    expect(p1.status).toBe(SubscriptionStatus.FROZEN);

    const p2 = rows.get(P2)!;
    expect(p2.startDate.toISOString()).toBe(iso(frozenAt.getTime() + p1Rem));
    expect(p2.endDate.toISOString()).toBe(iso(frozenAt.getTime() + p1Rem + p2Rem));
    expect(p2.remainingDays).toBe(10);
    expect(p2.isFrozen).toBe(true);
    expect(p2.frozenAt?.toISOString()).toBe(frozenAt.toISOString());
    expect(p2.status).toBe(SubscriptionStatus.FROZEN);
    expect(p2.updatedAt.getTime()).toBeGreaterThan(OLD.getTime());

    const user = await db.prisma.user.findUniqueOrThrow({ where: { id: USER } });
    expect(user.subscriptionTier).toBe(SubscriptionTier.MONTHLY);
    expect(user.subscriptionExpires).toBeNull();
  });

  it('keeps UTC timestamps in the timestamp(3) columns whatever time zone the writing session uses', async () => {
    await insertUser(db, USER);
    await insertPass(P1, '2026-02-01T00:00:00Z', {
      startDate: new Date('2026-03-10T00:00:00Z'),
      endDate: new Date('2026-03-20T00:00:00Z'),
    });
    const client = await db.client();
    await client.query("SET TIME ZONE 'Pacific/Auckland'");

    await db.prisma.$transaction(async (tx) => {
      // The writing connection runs in a far-off zone: a zone-dependent cast would show here.
      await tx.$executeRaw`SET LOCAL TIME ZONE 'Pacific/Auckland'`;
      const layout = await loadLayout(asTx(tx), USER, NOW);
      await relay(asTx(tx), USER, layout.passes, null, NOW);
    }, TX_OPTIONS);

    const { rows } = await client.query<{ s: string }>(
      "SELECT to_char(start_date, 'YYYY-MM-DD HH24:MI:SS.MS') AS s FROM subscriptions WHERE id = $1::uuid",
      [P1]
    );
    expect(rows[0]!.s).toBe('2026-03-10 12:00:00.000');
  });

  it('an empty live set writes no live statement and drops the user to FREE', async () => {
    await insertUser(db, USER, {
      subscriptionTier: 'MONTHLY',
      subscriptionExpires: new Date('2026-04-01T00:00:00Z'),
    });
    await insertPass(P1, '2026-02-01T00:00:00Z', {
      startDate: new Date('2026-02-01T00:00:00Z'),
      endDate: new Date('2026-03-01T00:00:00Z'),
    });

    const kept = await db.prisma.$transaction(async (tx) => {
      const layout = await loadLayout(asTx(tx), USER, NOW);
      return relay(asTx(tx), USER, layout.passes, layout.frozenAt, NOW);
    }, TX_OPTIONS);

    expect(kept).toEqual([]);
    const user = await db.prisma.user.findUniqueOrThrow({ where: { id: USER } });
    expect(user.subscriptionTier).toBe(SubscriptionTier.FREE);
    expect(user.subscriptionExpires).toBeNull();
  });
});
