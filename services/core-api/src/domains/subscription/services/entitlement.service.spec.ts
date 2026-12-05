/**
 * EntitlementService - canonical layout: stacking, refunds, pause/resume (freeze maths),
 * transfers, pending refunds, and a model-based property test.
 * Uses an in-memory Prisma fake so the real read/modify/write sequences are exercised.
 */

import { ConflictException } from '@nestjs/common';
import {
  EntitlementService,
  PurchaseOwnerChangedError,
  grantedTransactionKey,
  pendingRefundKey,
} from './entitlement.service';
import { pauseLogKey } from './entitlement-markers';
import { FakePrisma } from '../testing/fake-prisma';
import { DAY_MS, passRemainingMs } from '../subscription.utils';

import { asPromise } from '../../../common/async/as-promise';
const NOW = new Date('2026-11-25T12:00:00.000Z');
const at = (days: number) => new Date(NOW.getTime() + days * DAY_MS);
const U1 = 'u1';
const U2 = 'u2';

function setup(env: Record<string, string> = { NODE_ENV: 'test' }) {
  const db = new FakePrisma();
  const config = { get: (key: string) => env[key] };
  const service = new EntitlementService(db as any, config as any);
  return { db, service };
}

const purchase = (transactionId: string, productId = 'premium_1m') => ({
  transactionId,
  productId,
  store: 'APP_STORE' as const,
  environment: 'PRODUCTION' as const,
});

const inTx = <T>(db: FakePrisma, fn: (tx: any) => Promise<T>) => db.$transaction(fn);
const grant = (
  s: ReturnType<typeof setup>,
  userId: string,
  tx: string,
  when: Date,
  product = 'premium_1m'
) => inTx(s.db, (t) => s.service.grantPurchase(t, userId, purchase(tx, product), when));
const refund = (s: ReturnType<typeof setup>, tx: string, when: Date, pending?: any) =>
  inTx(s.db, (t) => s.service.refundPurchase(t, tx, when, pending));
const pausesOf = (s: ReturnType<typeof setup>, id = U1) => s.service.pausesUsed(s.db as any, id);
const seedPauses = (db: FakePrisma, userId: string, n: number) => {
  for (let i = 1; i <= n; i += 1)
    db.events.set(`pause:${userId}:${i}`, {
      id: `pause:${userId}:${i}`,
      type: 'PREMIUM_PAUSE',
      appUserId: userId,
    });
};
const expiry = (db: FakePrisma, id = U1) => db.users.get(id)?.subscriptionExpires as Date | null;
const row = (db: FakePrisma, tx: string) => db.rows().find((r) => r.storeTransactionId === tx)!;

describe('EntitlementService', () => {
  describe('grantPurchase (stacking)', () => {
    it('grants a 30 day monthly pass to a FREE user', async () => {
      const s = setup();
      s.db.addUser(U1);

      await expect(grant(s, U1, 'tx1', NOW)).resolves.toBe('granted');

      expect(s.db.users.get(U1)).toMatchObject({
        subscriptionTier: 'MONTHLY',
        subscriptionExpires: at(30),
      });
      expect(s.db.rows(U1)).toHaveLength(1);
      expect(s.db.rows(U1)[0]).toMatchObject({
        tier: 'MONTHLY',
        status: 'ACTIVE',
        store: 'APP_STORE',
        productId: 'premium_1m',
        storeTransactionId: 'tx1',
        totalDays: 30,
        startDate: NOW,
        endDate: at(30),
        autoRenewalEnabled: false,
      });
    });

    it('grants 90 days and QUARTERLY tier for premium_3m', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'tx1', NOW, 'premium_3m');
      expect(s.db.users.get(U1)).toMatchObject({
        subscriptionTier: 'QUARTERLY',
        subscriptionExpires: at(90),
      });
    });

    it('stacks onto an unexpired subscription: expiry + days, passes back-to-back', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'a', NOW);
      await grant(s, U1, 'b', at(20), 'premium_3m');

      expect(expiry(s.db)).toEqual(at(120));
      expect(s.db.users.get(U1)?.subscriptionTier).toBe('QUARTERLY');
      // re-laid from the purchase moment: A has 10 days left, B follows
      expect(row(s.db, 'a')).toMatchObject({ startDate: at(20), endDate: at(30) });
      expect(row(s.db, 'b')).toMatchObject({ startDate: at(30), endDate: at(120) });
    });

    it('starts from now when the previous pass already ran out, and marks it EXPIRED', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'a', NOW);
      await grant(s, U1, 'b', at(45));

      expect(expiry(s.db)).toEqual(at(75));
      expect(row(s.db, 'a').status).toBe('EXPIRED');
      expect(row(s.db, 'b')).toMatchObject({
        status: 'ACTIVE',
        startDate: at(45),
        endDate: at(75),
      });
    });

    it('is idempotent on the store transaction id', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'tx1', NOW);
      await expect(grant(s, U1, 'tx1', NOW)).resolves.toBe('duplicate');
      expect(s.db.rows(U1)).toHaveLength(1);
      expect(expiry(s.db)).toEqual(at(30));
    });

    it('ignores unknown products and unknown users', async () => {
      const s = setup();
      s.db.addUser(U1);
      await expect(grant(s, U1, 'tx1', NOW, 'gold_forever')).resolves.toBe('unknown_product');
      await expect(grant(s, 'ghost', 'tx2', NOW)).resolves.toBe('unknown_user');
      expect(s.db.rows()).toHaveLength(0);
    });

    it('stores amount and a valid currency, falls back to the default otherwise', async () => {
      const s = setup();
      s.db.addUser(U1);
      await inTx(s.db, (t) =>
        s.service.grantPurchase(t, U1, { ...purchase('tx1'), amount: 4.99, currency: 'usd' }, NOW)
      );
      await inTx(s.db, (t) =>
        s.service.grantPurchase(t, U1, { ...purchase('tx2'), currency: 'EURO' }, NOW)
      );
      const [a, b] = s.db.rows(U1);
      expect(a).toMatchObject({ amount: 4.99, currency: 'USD' });
      expect(b).toMatchObject({ amount: null, currency: 'EUR' });
    });

    it('locks the user row before reading entitlement', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'tx1', NOW);
      expect(s.db.lockLog).toContain(U1);
    });

    it('a purchase while paused stays paused: its days join the saved time, everything resumes together', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'old', NOW);
      await s.service.pause(U1, at(10)); // 20 days saved
      await grant(s, U1, 'new', at(15));

      // still paused: no expiry, both passes frozen, remaining days = saved 20 + new 30
      expect(expiry(s.db)).toBeNull();
      expect(row(s.db, 'old')).toMatchObject({
        isFrozen: true,
        status: 'FROZEN',
        frozenAt: at(10),
      });
      expect(row(s.db, 'new')).toMatchObject({
        isFrozen: true,
        status: 'FROZEN',
        frozenAt: at(10),
        remainingDays: 30,
      });
      const savedMs = s.db.rows(U1).reduce((n, r) => n + passRemainingMs(r as any, at(15)), 0);
      expect(savedMs).toBe(50 * DAY_MS);

      await s.service.resume(U1, at(40));
      expect(expiry(s.db)).toEqual(at(40 + 20 + 30));
      expect(row(s.db, 'old')).toMatchObject({ isFrozen: false, status: 'ACTIVE' });
    });
  });

  describe('refundPurchase', () => {
    it('marks the only pass REFUNDED and ends premium', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'tx1', NOW);

      await expect(refund(s, 'tx1', at(1))).resolves.toBe('refunded');

      expect(row(s.db, 'tx1').status).toBe('REFUNDED');
      expect(s.db.users.get(U1)).toMatchObject({
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
    });

    it('removes exactly what the refunded pass still has left (A day 5 left, B untouched)', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'A', at(-25));
      await grant(s, U1, 'B', at(-25));

      // A: -25..5, B: 5..35. Refund A now: A has 5 days left, B its full 30 -> expiry now+30.
      await refund(s, 'A', NOW);

      expect(expiry(s.db)).toEqual(at(30));
      expect(row(s.db, 'A').status).toBe('REFUNDED');
      expect(row(s.db, 'B')).toMatchObject({ status: 'ACTIVE', startDate: NOW, endDate: at(30) });
    });

    it('does not cut into other passes when the refunded pass was fully consumed', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'old', at(-60));
      await grant(s, U1, 'new', at(-1));
      // old ran out at -30, new started at -1 -> 29 days left
      const before = expiry(s.db);
      await refund(s, 'old', NOW);
      expect(expiry(s.db)).toEqual(before);
      expect(row(s.db, 'old').status).toBe('REFUNDED');
    });

    it('is idempotent: refunding twice changes nothing the second time', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'A', NOW);
      await grant(s, U1, 'B', NOW);
      await refund(s, 'A', NOW);
      const after = expiry(s.db);
      await expect(refund(s, 'A', at(3))).resolves.toBe('duplicate');
      expect(expiry(s.db)).toEqual(after);
    });

    it('reports an unknown transaction when it cannot be recorded', async () => {
      const s = setup();
      await expect(refund(s, 'nope', NOW)).resolves.toBe('unknown_transaction');
      expect(s.db.rows()).toHaveLength(0);
    });
  });

  describe('stale dates: windows are re-laid after every operation', () => {
    it('pause day 1, resume day 40, refund A day 41 -> expiry day 71 (not 99)', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'A', NOW); // 0-30
      await grant(s, U1, 'B', NOW); // 30-60

      await s.service.pause(U1, at(1));
      await s.service.resume(U1, at(40));
      expect(expiry(s.db)).toEqual(at(99));

      await refund(s, 'A', at(41));

      expect(expiry(s.db)).toEqual(at(71));
      expect(row(s.db, 'B')).toMatchObject({
        startDate: at(41),
        endDate: at(71),
        status: 'ACTIVE',
      });
    });

    it('A, B, C: refund A day 20 -> expiry 80; refund B day 45 -> expiry 75 (not 65)', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'A', NOW);
      await grant(s, U1, 'B', NOW);
      await grant(s, U1, 'C', NOW);
      expect(expiry(s.db)).toEqual(at(90));

      await refund(s, 'A', at(20));
      expect(expiry(s.db)).toEqual(at(80));

      await refund(s, 'B', at(45));
      expect(expiry(s.db)).toEqual(at(75));
    });

    it('moving a pass re-lays the sender, so a later refund of its neighbour is exact', async () => {
      const s = setup();
      s.db.addUser(U1);
      s.db.addUser(U2);
      await grant(s, U1, 'A', NOW);
      await grant(s, U1, 'B', NOW);
      await grant(s, U1, 'C', NOW); // 0-30, 30-60, 60-90

      // A moves to U2 on day 10 with 20 days left
      await inTx(s.db, (t) =>
        s.service.reconcilePurchases(t, U2, [{ ...rc('A'), purchasedAt: NOW }], at(10))
      );
      expect(expiry(s.db, U1)).toEqual(at(70)); // B + C = 60 days from day 10
      expect(expiry(s.db, U2)).toEqual(at(30));

      await refund(s, 'B', at(25)); // B: 10..40 laid, at day 25 -> 15 left
      expect(expiry(s.db, U1)).toEqual(at(25 + 30)); // only C (30 days) left
    });
  });

  describe('pause / resume (freeze maths)', () => {
    const active = async (s: ReturnType<typeof setup>) => {
      s.db.addUser(U1);
      await grant(s, U1, 'A', at(-20)); // 10 days left now
    };

    it('pause keeps the remaining time and clears the expiry (not premium while paused)', async () => {
      const s = setup();
      await active(s);

      await s.service.pause(U1, NOW);

      expect(s.db.users.get(U1)).toMatchObject({
        subscriptionTier: 'MONTHLY',
        subscriptionExpires: null,
      });
      expect(s.db.rows(U1)[0]).toMatchObject({
        isFrozen: true,
        status: 'FROZEN',
        frozenAt: NOW,
        remainingDays: 10,
        startDate: NOW,
        endDate: at(10),
      });
      await expect(pausesOf(s)).resolves.toBe(1);
    });

    it('resume sets expiry = now + saved time; pause then resume loses nothing', async () => {
      const s = setup();
      await active(s);

      await s.service.pause(U1, NOW);
      await s.service.resume(U1, at(7));

      expect(expiry(s.db)).toEqual(at(17));
      expect(s.db.rows(U1)[0]).toMatchObject({ isFrozen: false, frozenAt: null, status: 'ACTIVE' });
      await expect(pausesOf(s)).resolves.toBe(1);
    });

    it('never gains time: 5 pause/resume cycles with odd durations keep the exact remaining time', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'A', new Date(NOW.getTime() - 19.7 * DAY_MS)); // 10.3 days left
      const original = expiry(s.db)!;
      let t = NOW.getTime();
      let paused = 0;

      for (let i = 0; i < 5; i += 1) {
        const pauseAt = new Date(t + 123_456_789 + i * 7);
        const resumeAt = new Date(pauseAt.getTime() + 98_765_432 + i * 11);
        const savedMs = expiry(s.db)!.getTime() - pauseAt.getTime();

        await s.service.pause(U1, pauseAt);
        await s.service.resume(U1, resumeAt);

        expect(expiry(s.db)!.getTime() - resumeAt.getTime()).toBe(savedMs);
        paused += resumeAt.getTime() - pauseAt.getTime();
        t = resumeAt.getTime();
      }
      expect(expiry(s.db)!.getTime()).toBe(original.getTime() + paused);
    });

    it('409 when pausing without active premium', async () => {
      const s = setup();
      s.db.addUser(U1);
      await expect(s.service.pause(U1, NOW)).rejects.toThrow(ConflictException);
    });

    it('409 when the premium already ran out', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'A', at(-40));
      await expect(s.service.pause(U1, NOW)).rejects.toThrow(ConflictException);
    });

    it('409 when already paused', async () => {
      const s = setup();
      await active(s);
      await s.service.pause(U1, NOW);
      await expect(s.service.pause(U1, at(1))).rejects.toThrow(/already paused/);
    });

    it('409 when all pauses are used (maxFreezes)', async () => {
      const s = setup();
      await active(s);
      seedPauses(s.db, U1, 5);
      await expect(s.service.pause(U1, NOW)).rejects.toThrow(/all your pauses/);
      expect(expiry(s.db)).toEqual(at(10));
    });

    it('409 when resuming a subscription that is not paused', async () => {
      const s = setup();
      await active(s);
      await expect(s.service.resume(U1, NOW)).rejects.toThrow(ConflictException);
    });

    it('counts pauses per user across all their passes (5 pauses, then 409)', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'A', NOW);
      await grant(s, U1, 'B', NOW);
      for (let i = 0; i < 5; i += 1) {
        await s.service.pause(U1, at(i * 2 + 1));
        await s.service.resume(U1, at(i * 2 + 2));
      }
      await expect(pausesOf(s)).resolves.toBe(5);
      await expect(s.service.pause(U1, at(20))).rejects.toThrow(/all your pauses/);
    });

    it('a transferred pass does not move pauses: the sender gets none back, the receiver loses none', async () => {
      const s = setup();
      s.db.addUser(U1);
      s.db.addUser(U2);
      await grant(s, U1, 'A', NOW);
      for (let i = 0; i < 5; i += 1) {
        await s.service.pause(U1, at(i * 2 + 1));
        await s.service.resume(U1, at(i * 2 + 2));
      }
      await expect(s.service.pause(U1, at(11))).rejects.toThrow(/all your pauses/);

      // A (with the pauses that were used on it) moves to U2; U1 buys a new pass.
      await inTx(s.db, (t) => s.service.reconcilePurchases(t, U2, [rc('A')], at(12)));
      await grant(s, U1, 'B', at(12));

      // Sender: still has no pauses left even though the pass that "held" them is gone.
      await expect(s.service.pause(U1, at(13))).rejects.toThrow(/all your pauses/);
      await expect(pausesOf(s, U1)).resolves.toBe(5);
      // Receiver: a full set of pauses, none inherited from the sender.
      await expect(pausesOf(s, U2)).resolves.toBe(0);
      await s.service.pause(U2, at(13));
      await expect(pausesOf(s, U2)).resolves.toBe(1);
    });

    it('legacy per-pass counts seed the log (max over the passes) and the count never drops', async () => {
      const s = setup();
      s.db.addUser(U1);
      s.db.addSubscription({
        userId: U1,
        tier: 'MONTHLY',
        startDate: at(-10),
        endDate: at(20),
        totalDays: 30,
        remainingDays: 20,
        storeTransactionId: 'legacy',
        store: 'APP_STORE',
        productId: 'premium_1m',
        freezeCount: 4,
      });
      await expect(pausesOf(s)).resolves.toBe(0); // the log itself is empty
      const rows = s.db.rows(U1) as any[];
      await expect(s.service.pauseCount(s.db as any, U1, rows)).resolves.toEqual({
        used: 4,
        legacy: 4,
      });

      const createMany = jest.spyOn(s.db.paymentWebhookEvent, 'createMany');
      await s.service.pause(U1, NOW); // 5th pause allowed
      // The 4 legacy pauses are written as ONE statement, ids 1..4; the new pause is id 5.
      expect(createMany).toHaveBeenCalledTimes(1);
      expect(createMany.mock.calls[0]?.[0].data.map((d) => d.id)).toEqual(
        [1, 2, 3, 4].map((n) => pauseLogKey(U1, n))
      );
      expect([...s.db.events.keys()].sort()).toEqual(
        [1, 2, 3, 4, 5].map((n) => pauseLogKey(U1, n)).sort()
      );
      await expect(s.service.pauseCount(s.db as any, U1, rows)).resolves.toEqual({
        used: 5,
        legacy: 0,
      });
      await s.service.resume(U1, at(1));
      await expect(s.service.pause(U1, at(2))).rejects.toThrow(/all your pauses/);
    });

    it('a pause whose legacy log ids already exist fails as a whole and writes nothing', async () => {
      const s = setup();
      s.db.addUser(U1);
      s.db.addSubscription({
        userId: U1,
        tier: 'MONTHLY',
        startDate: at(-10),
        endDate: at(20),
        totalDays: 30,
        remainingDays: 20,
        storeTransactionId: 'legacy2',
        store: 'APP_STORE',
        productId: 'premium_1m',
        freezeCount: 2,
      });
      // Raced: another pause already wrote id 2 after this one counted an empty log.
      s.db.events.set(pauseLogKey(U1, 2), { id: pauseLogKey(U1, 2) });

      await expect(s.service.pause(U1, NOW)).rejects.toMatchObject({ code: 'P2002' });
      expect([...s.db.events.keys()]).toEqual([pauseLogKey(U1, 2)]); // id 1 was not left behind
      expect(s.db.rows(U1)[0]).toMatchObject({ isFrozen: false });
    });

    it('a pause that raced (same n) fails instead of being counted twice', async () => {
      const s = setup();
      await active(s);
      jest
        .spyOn(s.db.paymentWebhookEvent, 'create')
        .mockRejectedValueOnce(Object.assign(new Error('unique'), { code: 'P2002' }));
      await expect(s.service.pause(U1, NOW)).rejects.toMatchObject({ code: 'P2002' });
      expect(s.db.rows(U1)[0]).toMatchObject({ status: 'ACTIVE', isFrozen: false }); // rolled back
    });

    it('a refund while paused removes exactly that pass saved time', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'A', NOW);
      await grant(s, U1, 'B', NOW);
      await s.service.pause(U1, at(10)); // A 20 left, B 30 -> 50 saved

      await refund(s, 'A', at(100));

      expect(row(s.db, 'B')).toMatchObject({
        isFrozen: true,
        status: 'FROZEN',
        startDate: at(10),
        endDate: at(40),
      });
      expect(expiry(s.db)).toBeNull();
      await s.service.resume(U1, at(100));
      expect(expiry(s.db)).toEqual(at(130));
    });

    it('refunding the only paused pass ends premium', async () => {
      const s = setup();
      await active(s);
      await s.service.pause(U1, NOW);
      await refund(s, 'A', at(3));
      expect(s.db.users.get(U1)).toMatchObject({
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
      expect(s.db.rows(U1)[0]).toMatchObject({ status: 'REFUNDED', isFrozen: false });
    });
  });

  describe('pending refund (refund before purchase)', () => {
    const pending = (tx: string) => ({ userId: U1, input: purchase(tx) });

    it('records a zero-day REFUNDED row for an unknown transaction', async () => {
      const s = setup();
      s.db.addUser(U1);

      await expect(refund(s, 'late', NOW, pending('late'))).resolves.toBe('recorded_pending');

      expect(row(s.db, 'late')).toMatchObject({ status: 'REFUNDED', totalDays: 0, userId: U1 });
      expect(s.db.users.get(U1)?.subscriptionTier).toBe('FREE');
    });

    it('the purchase arriving later (webhook grant) is never granted', async () => {
      const s = setup();
      s.db.addUser(U1);
      await refund(s, 'late', NOW, pending('late'));

      await expect(grant(s, U1, 'late', at(1))).resolves.toBe('duplicate');

      expect(s.db.users.get(U1)).toMatchObject({
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
      expect(s.db.rows(U1)).toHaveLength(1);
    });

    it('/sync reconcile does not grant it either', async () => {
      const s = setup();
      s.db.addUser(U1);
      await refund(s, 'late', NOW, pending('late'));

      const result = await inTx(s.db, (t) =>
        s.service.reconcilePurchases(t, U1, [rc('late')], at(1))
      );

      expect(result).toEqual({ granted: 0, moved: 0 });
      expect(s.db.users.get(U1)?.subscriptionTier).toBe('FREE');
    });

    it('a replayed pending refund is a duplicate', async () => {
      const s = setup();
      s.db.addUser(U1);
      await refund(s, 'late', NOW, pending('late'));
      await expect(refund(s, 'late', at(1), pending('late'))).resolves.toBe('duplicate');
    });
  });

  describe('refund that cannot be attributed to a user (anonymous / unknown app_user_id)', () => {
    const anonymous = { userId: null, appUserId: '$RCAnonymousID:abc' };

    it('is recorded as a pending refund keyed by the transaction id', async () => {
      const s = setup();
      await expect(refund(s, 'tx-anon', NOW, anonymous)).resolves.toBe('recorded_pending');
      expect(s.db.events.get(pendingRefundKey('tx-anon'))).toMatchObject({
        type: 'PENDING_REFUND',
        appUserId: '$RCAnonymousID:abc',
      });
      expect(s.db.rows()).toHaveLength(0);
    });

    it('a replay is a duplicate', async () => {
      const s = setup();
      await refund(s, 'tx-anon', NOW, anonymous);
      await expect(refund(s, 'tx-anon', at(1), anonymous)).resolves.toBe('duplicate');
    });

    it('the purchase is never granted later: not by webhook (alias) and not by /sync', async () => {
      const s = setup();
      s.db.addUser(U1);
      await refund(s, 'tx-anon', NOW, anonymous);

      await expect(grant(s, U1, 'tx-anon', at(1))).resolves.toBe('refunded');
      const synced = await inTx(s.db, (t) =>
        s.service.reconcilePurchases(t, U1, [rc('tx-anon')], at(2))
      );

      expect(synced).toEqual({ granted: 0, moved: 0 });
      expect(s.db.rows()).toHaveLength(0);
      expect(s.db.users.get(U1)).toMatchObject({
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
    });

    it('other transactions are unaffected', async () => {
      const s = setup();
      s.db.addUser(U1);
      await refund(s, 'tx-anon', NOW, anonymous);
      await expect(grant(s, U1, 'other', at(1))).resolves.toBe('granted');
    });

    it('a refund of a purchase we already hold is applied whatever the app_user_id says', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'tx1', NOW);
      await expect(refund(s, 'tx1', at(1), anonymous)).resolves.toBe('refunded');
      expect(s.db.events.has(pendingRefundKey('tx1'))).toBe(false);
    });

    describe('grant vs refund of the same transaction (ordering, serialised by one advisory lock)', () => {
      const KEY = pendingRefundKey('tx-race');

      /** Runs `onAdvisory` when the advisory lock is requested = "while we wait for the lock". */
      const onAdvisoryLock = (
        s: ReturnType<typeof setup>,
        onAdvisory: () => void,
        order: string[] = []
      ) => {
        const original = s.db.$queryRaw;
        s.db.$queryRaw = (...args: unknown[]) =>
          asPromise(() => {
            const sql = ((args[0] as readonly string[]) ?? []).join('?');
            const advisory = sql.includes('pg_advisory_xact_lock');
            order.push(advisory ? `advisory:${String(args[1])}` : `user:${String(args[1])}`);
            if (advisory) onAdvisory();
            return original(...args);
          });
      };

      it('the grant takes its user lock first, then the advisory lock; the refund takes the same key', async () => {
        const grantSide = setup();
        grantSide.db.addUser(U1);
        const grantOrder: string[] = [];
        onAdvisoryLock(grantSide, () => undefined, grantOrder);
        await grant(grantSide, U1, 'tx-race', NOW);
        expect(grantOrder).toEqual([`user:${U1}`, `advisory:${KEY}`]);

        const refundSide = setup();
        const refundOrder: string[] = [];
        onAdvisoryLock(refundSide, () => undefined, refundOrder);
        await refund(refundSide, 'tx-race', NOW, anonymous);
        expect(refundOrder).toEqual([`advisory:${KEY}`]); // a refund holds no user lock
      });

      it('a refund marker committed while the grant waited for the lock: the grant is refused, nothing written', async () => {
        const s = setup();
        s.db.addUser(U1);
        onAdvisoryLock(s, () => {
          s.db.events.set(KEY, {
            id: KEY,
            type: 'PENDING_REFUND',
            appUserId: '$RCAnonymousID:abc',
          });
        });

        await expect(grant(s, U1, 'tx-race', NOW)).resolves.toBe('refunded');

        expect(s.db.rows()).toHaveLength(0);
        expect(s.db.users.get(U1)).toMatchObject({
          subscriptionTier: 'FREE',
          subscriptionExpires: null,
        });
      });

      it('a ledger row committed while the grant waited for the lock: duplicate, no second row', async () => {
        const s = setup();
        s.db.addUser(U1);
        onAdvisoryLock(s, () => {
          s.db.addSubscription({
            userId: U1,
            tier: 'MONTHLY',
            startDate: NOW,
            endDate: at(30),
            totalDays: 30,
            remainingDays: 30,
            storeTransactionId: 'tx-race',
            store: 'APP_STORE',
            productId: 'premium_1m',
          });
        });

        await expect(grant(s, U1, 'tx-race', NOW)).resolves.toBe('duplicate');
        expect(s.db.rows()).toHaveLength(1);
      });

      it('a grant committed while the anonymous refund waited for the lock: the refund writes no marker and retries', async () => {
        const s = setup();
        s.db.addUser(U1);
        onAdvisoryLock(s, () => {
          s.db.addSubscription({
            userId: U1,
            tier: 'MONTHLY',
            startDate: NOW,
            endDate: at(30),
            totalDays: 30,
            remainingDays: 30,
            storeTransactionId: 'tx-race',
            store: 'APP_STORE',
            productId: 'premium_1m',
          });
        });

        const create = jest.spyOn(s.db.paymentWebhookEvent, 'create');

        await expect(refund(s, 'tx-race', NOW, anonymous)).rejects.toThrow(
          PurchaseOwnerChangedError
        );

        expect(create).not.toHaveBeenCalled(); // no marker was written; the retry finds the row and refunds it
      });

      it('the pending-refund ROW path (known user) takes the same lock as the marker path', async () => {
        const s = setup();
        s.db.addUser(U1);
        await refund(s, 'tx-race', NOW, { userId: U1, input: purchase('tx-race') });
        await refund(s, 'tx-marker', NOW, anonymous);
        expect(s.db.advisoryLog).toEqual([KEY, pendingRefundKey('tx-marker')]);
      });
    });

    it('keeps the key within the 128 char event id limit for very long transaction ids', () => {
      expect(pendingRefundKey('t'.repeat(255)).length).toBeLessThanOrEqual(128);
      expect(pendingRefundKey('t'.repeat(255))).not.toBe(pendingRefundKey('t'.repeat(254)));
      expect(pendingRefundKey('tx-1')).toBe('refund:tx-1');
      // hashed keys use their own prefix, so a literal id that looks like a hash cannot collide
      expect(pendingRefundKey('t'.repeat(255))).toMatch(/^refundh:[0-9a-f]{64}$/);
      expect(grantedTransactionKey('t'.repeat(255))).toMatch(/^txnh:[0-9a-f]{64}$/);
      expect(pendingRefundKey('sha256:' + 'a'.repeat(64))).toBe('refund:sha256:' + 'a'.repeat(64));
    });
  });

  describe('a store transaction is granted at most once, ever', () => {
    const KEY = grantedTransactionKey('tx1');

    it('the first grant writes a permanent marker in the same transaction', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'tx1', NOW);
      expect(s.db.events.get(KEY)).toMatchObject({ type: 'STORE_TRANSACTION', appUserId: U1 });
    });

    it('a failed grant leaves no marker (rolled back with it)', async () => {
      const s = setup();
      s.db.addUser(U1);
      jest.spyOn(s.db.subscription, 'create').mockRejectedValueOnce(new Error('db down'));
      await expect(grant(s, U1, 'tx1', NOW)).rejects.toThrow('db down');
      expect(s.db.events.has(KEY)).toBe(false);
      await expect(grant(s, U1, 'tx1', NOW)).resolves.toBe('granted');
    });

    it('the same transaction granted to a second account after the first account rows are deleted -> 0 days', async () => {
      const s = setup();
      s.db.addUser(U1);
      s.db.addUser(U2);
      await grant(s, U1, 'tx1', NOW);
      // account deletion: cascade removes the Subscription rows, the marker (no FK) stays
      s.db.subscriptions.clear();
      s.db.users.delete(U1);

      await expect(grant(s, U2, 'tx1', at(1))).resolves.toBe('duplicate'); // webhook (alias / re-login)
      const synced = await inTx(s.db, (t) =>
        s.service.reconcilePurchases(t, U2, [rc('tx1')], at(2))
      ); // /sync

      expect(synced).toEqual({ granted: 0, moved: 0 });
      expect(s.db.rows()).toHaveLength(0);
      expect(s.db.users.get(U2)).toMatchObject({
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
    });

    it('a refunded-before-known purchase (zero-day row) also stays consumed after the row is gone', async () => {
      const s = setup();
      s.db.addUser(U1);
      s.db.addUser(U2);
      await refund(s, 'tx1', NOW, { userId: U1, input: purchase('tx1') });
      s.db.subscriptions.clear();
      await expect(grant(s, U2, 'tx1', at(1))).resolves.toBe('duplicate');
    });

    it('other transactions are unaffected by a marker', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'tx1', NOW);
      await expect(grant(s, U1, 'tx2', NOW)).resolves.toBe('granted');
    });

    it('a marker committed while the grant waited for the advisory lock refuses the grant', async () => {
      const s = setup();
      s.db.addUser(U1);
      const original = s.db.$queryRaw;
      s.db.$queryRaw = (...args: unknown[]) =>
        asPromise(() => {
          if (((args[0] as readonly string[]) ?? []).join('?').includes('pg_advisory_xact_lock')) {
            s.db.events.set(KEY, { id: KEY, type: 'STORE_TRANSACTION', appUserId: U2 });
          }
          return original(...args);
        });
      await expect(grant(s, U1, 'tx1', NOW)).resolves.toBe('duplicate');
      expect(s.db.rows()).toHaveLength(0);
    });

    it('TRANSFER is unaffected: moving an existing row needs no new grant', async () => {
      const s = setup();
      s.db.addUser(U1);
      s.db.addUser(U2);
      await grant(s, U1, 'tx1', at(-10)); // 20 days left at NOW

      const result = await inTx(s.db, (t) => s.service.reconcilePurchases(t, U2, [rc('tx1')], NOW));

      expect(result).toEqual({ granted: 0, moved: 1 });
      expect(row(s.db, 'tx1').userId).toBe(U2);
      expect(expiry(s.db, U2)).toEqual(at(20)); // it carries what it had left, not a fresh pass
      // and it can move back
      await inTx(s.db, (t) => s.service.reconcilePurchases(t, U1, [rc('tx1')], NOW));
      expect(row(s.db, 'tx1').userId).toBe(U1);
    });

    it('a revoked pass reclaimed through /sync is a move, not a second grant', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'tx1', NOW);
      await inTx(s.db, (t) => s.service.revokeTransferred(t, row(s.db, 'tx1') as any, at(10)));
      const result = await inTx(s.db, (t) =>
        s.service.reconcilePurchases(t, U1, [rc('tx1')], at(10))
      );
      expect(result).toEqual({ granted: 0, moved: 1 });
      expect(expiry(s.db)).toEqual(at(30));
    });
  });

  describe('late grants are fair: full days, after the existing passes', () => {
    const lateAt = (days: number) => rc('late', { purchasedAt: at(days) });

    it('late webhook (purchased long ago): the full 30 days from grant time', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'late', NOW); // the webhook ignores the purchase time
      expect(expiry(s.db)).toEqual(at(30));
    });

    it('late /sync restore of a 200-day-old purchase: full days (never granted twice thanks to the marker)', async () => {
      const s = setup();
      s.db.addUser(U1);
      const first = await inTx(s.db, (t) =>
        s.service.reconcilePurchases(t, U1, [lateAt(-200)], NOW)
      );
      const second = await inTx(s.db, (t) =>
        s.service.reconcilePurchases(t, U1, [lateAt(-200)], at(1))
      );
      expect(first).toEqual({ granted: 1, moved: 0 });
      expect(second).toEqual({ granted: 0, moved: 0 });
      expect(expiry(s.db)).toEqual(at(30));
    });

    it('late /sync restore of a stacked pass: full days AFTER the existing passes', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'A', NOW); // 30 days
      await inTx(s.db, (t) => s.service.reconcilePurchases(t, U1, [lateAt(-40)], at(5)));

      expect(expiry(s.db)).toEqual(at(5 + 25 + 30)); // A's 25 days left, then the restored 30
      expect(row(s.db, 'late')).toMatchObject({ startDate: at(30), endDate: at(60) });
    });

    it('several restored passes are stacked in the order they were bought', async () => {
      const s = setup();
      s.db.addUser(U1);
      await inTx(s.db, (t) =>
        s.service.reconcilePurchases(
          t,
          U1,
          [
            rc('new', { purchasedAt: at(-5), productId: 'premium_1m' }),
            rc('old', { purchasedAt: at(-50), productId: 'premium_3m' }),
          ],
          NOW
        )
      );
      expect(row(s.db, 'old')).toMatchObject({ startDate: NOW, endDate: at(90) });
      expect(row(s.db, 'new')).toMatchObject({ startDate: at(90), endDate: at(120) });
    });

    it('a sync takes the advisory locks of the transactions it may grant in one statement', async () => {
      const s = setup();
      s.db.addUser(U1);
      await inTx(s.db, (t) =>
        s.service.reconcilePurchases(t, U1, [rc('t-z'), rc('t-a'), rc('t-m')], NOW)
      );
      expect(s.db.advisoryLog).toEqual(['t-a', 't-m', 't-z'].map(pendingRefundKey));
    });
  });

  describe('sandbox gate', () => {
    it.each([
      [{ NODE_ENV: 'production' }, false],
      [{ NODE_ENV: 'staging' }, false],
      [{}, false],
      [{ NODE_ENV: 'development' }, true],
      [{ NODE_ENV: 'test' }, true],
      [{ NODE_ENV: 'production', REVENUECAT_ALLOW_SANDBOX: 'true' }, true],
      [{ NODE_ENV: 'production', REVENUECAT_ALLOW_SANDBOX: 'false' }, false],
      [{ NODE_ENV: 'staging', REVENUECAT_ALLOW_SANDBOX: 'true' }, true],
    ])('%j -> sandbox allowed: %s', (env, allowed) => {
      expect(setup(env as Record<string, string>).service.isSandboxAllowed()).toBe(allowed);
    });
  });

  describe('reconcilePurchases / transfers', () => {
    it('grants missing purchases once and skips the ones already owned', async () => {
      const s = setup();
      s.db.addUser(U1);
      const first = await inTx(s.db, (t) =>
        s.service.reconcilePurchases(t, U1, [rc('a'), rc('b')], NOW)
      );
      const second = await inTx(s.db, (t) =>
        s.service.reconcilePurchases(t, U1, [rc('a'), rc('b')], NOW)
      );
      expect(first).toEqual({ granted: 2, moved: 0 });
      expect(second).toEqual({ granted: 0, moved: 0 });
      expect(expiry(s.db)).toEqual(at(60));
    });

    it('moves a purchase owned by another user together with the time it has left', async () => {
      const s = setup();
      s.db.addUser(U1);
      s.db.addUser(U2);
      await grant(s, U1, 'moved', at(-10)); // 20 days left

      const result = await inTx(s.db, (t) =>
        s.service.reconcilePurchases(t, U2, [rc('moved')], NOW)
      );

      expect(result).toEqual({ granted: 0, moved: 1 });
      expect(s.db.rows(U2)).toHaveLength(1);
      expect(s.db.rows(U1)).toHaveLength(0);
      expect(expiry(s.db, U2)).toEqual(at(20));
      expect(s.db.users.get(U1)).toMatchObject({
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
    });

    it('measures a pass of a PAUSED sender from its saved time, not from now', async () => {
      const s = setup();
      s.db.addUser(U1);
      s.db.addUser(U2);
      await grant(s, U1, 'A', NOW);
      await s.service.pause(U1, at(10)); // 20 days saved

      await inTx(s.db, (t) => s.service.reconcilePurchases(t, U2, [rc('A')], at(25)));

      expect(expiry(s.db, U2)).toEqual(at(25 + 20));
      expect(s.db.users.get(U1)).toMatchObject({
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
    });

    it('a pass moved to a paused receiver stays paused with its time', async () => {
      const s = setup();
      s.db.addUser(U1);
      s.db.addUser(U2);
      await grant(s, U1, 'A', NOW); // 30
      await grant(s, U2, 'R', NOW); // 30
      await s.service.pause(U2, at(10)); // 20 saved

      await inTx(s.db, (t) => s.service.reconcilePurchases(t, U2, [rc('A')], at(10)));

      expect(expiry(s.db, U2)).toBeNull();
      await s.service.resume(U2, at(50));
      expect(expiry(s.db, U2)).toEqual(at(50 + 20 + 20));
    });

    it('a pass revoked by a transfer regains its unconsumed time when reclaimed through /sync', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'A', NOW);
      await inTx(s.db, (t) => s.service.revokeTransferred(t, row(s.db, 'A') as any, at(10)));

      expect(row(s.db, 'A').status).toBe('EXPIRED');
      expect(s.db.users.get(U1)).toMatchObject({
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });

      const result = await inTx(s.db, (t) =>
        s.service.reconcilePurchases(t, U1, [rc('A')], at(30))
      );

      expect(result).toEqual({ granted: 0, moved: 1 });
      expect(row(s.db, 'A')).toMatchObject({ status: 'ACTIVE', userId: U1 });
      expect(expiry(s.db)).toEqual(at(30 + 20)); // the 20 days it had left, not 0
    });

    it('a revoked pass reclaimed by ANOTHER user also carries its time (never moved with 0 days)', async () => {
      const s = setup();
      s.db.addUser(U1);
      s.db.addUser(U2);
      await grant(s, U1, 'A', NOW);
      await inTx(s.db, (t) => s.service.revokeTransferred(t, row(s.db, 'A') as any, at(10)));

      await inTx(s.db, (t) => s.service.reconcilePurchases(t, U2, [rc('A')], at(40)));

      expect(expiry(s.db, U2)).toEqual(at(60));
      expect(row(s.db, 'A').userId).toBe(U2);
    });

    it('a naturally consumed pass does not come back to life', async () => {
      const s = setup();
      s.db.addUser(U1);
      await grant(s, U1, 'A', at(-40)); // ran out at -10
      await grant(s, U1, 'B', at(-5)); // laid after A
      await inTx(s.db, (t) => s.service.reconcilePurchases(t, U1, [rc('A')], NOW));
      expect(row(s.db, 'A').status).toBe('EXPIRED');
      expect(expiry(s.db)).toEqual(at(25));
    });

    it('skips SANDBOX purchases unless sandbox is allowed', async () => {
      const sandbox = rc('sb', { environment: 'SANDBOX' });
      const prod = setup({ NODE_ENV: 'production' });
      prod.db.addUser(U1);
      const dev = setup({ NODE_ENV: 'development' });
      dev.db.addUser(U1);
      const opted = setup({ NODE_ENV: 'production', REVENUECAT_ALLOW_SANDBOX: 'true' });
      opted.db.addUser(U1);

      for (const [env, expected] of [
        [prod, 0],
        [dev, 1],
        [opted, 1],
      ] as const) {
        const result = await inTx(env.db, (t) =>
          env.service.reconcilePurchases(t, U1, [sandbox], NOW)
        );
        expect(result.granted).toBe(expected);
      }
      expect(dev.db.rows()[0]?.environment).toBe('SANDBOX');
    });

    it('locks all involved users in sorted id order (no deadlocks)', async () => {
      const s = setup();
      s.db.addUser('b-user');
      s.db.addUser('a-user');
      await grant(s, 'a-user', 'A', NOW);
      s.db.lockLog = [];

      await inTx(s.db, (t) => s.service.reconcilePurchases(t, 'b-user', [rc('A')], at(1)));

      expect(s.db.lockLog).toEqual(['a-user', 'b-user']);
    });

    it('lockPurchaseOwners takes the receivers, senders and purchase owners in ONE sorted pass', async () => {
      const s = setup();
      for (const id of ['u-1', 'u-2', 'u-3', 'u-4']) s.db.addUser(id);
      await grant(s, 'u-1', 'X', NOW); // owned by the lowest id
      await grant(s, 'u-4', 'Y', NOW);
      s.db.lockLog = [];

      await inTx(s.db, (t) =>
        s.service.lockPurchaseOwners(t, ['u-3', 'u-2'], ['Y', 'X', 'unknown'])
      );

      expect(s.db.lockLog).toEqual(['u-1', 'u-2', 'u-3', 'u-4']);
    });

    it('never locks a user out of order after the up-front lock (moves, grants, attach)', async () => {
      const s = setup();
      for (const id of ['u-1', 'u-2', 'u-3']) s.db.addUser(id);
      await grant(s, 'u-1', 'X', NOW);
      await grant(s, 'u-2', 'Y', NOW);
      s.db.lockLog = [];

      // receiver u-3 takes X (u-1) and Y (u-2) and gets a new purchase
      await inTx(s.db, (t) =>
        s.service.reconcilePurchases(t, 'u-3', [rc('X'), rc('Y'), rc('Z')], at(1))
      );

      const firstSeen = [...new Set(s.db.lockLog)];
      expect(firstSeen).toEqual(['u-1', 'u-2', 'u-3']);
      expect(s.db.lockLog.slice(0, 3)).toEqual(['u-1', 'u-2', 'u-3']);
    });

    it.each([
      [
        'a pass of the same transaction commits for ANOTHER user while we wait for the advisory lock',
        false,
      ],
      ['... and that user already has a live pass of their own (its expiry must stay)', true],
    ])('%s -> retryable 409, nothing written for that user', async (_label, withLivePass) => {
      const s = setup();
      for (const id of ['u-1', 'u-3']) s.db.addUser(id);
      if (withLivePass) await grant(s, 'u-1', 'P', NOW);
      s.db.lockLog = [];
      const expiryBefore = expiry(s.db, 'u-1');
      const original = s.db.$queryRaw;
      s.db.$queryRaw = (...args: unknown[]) =>
        asPromise(() => {
          if (((args[0] as readonly string[]) ?? []).join('?').includes('pg_advisory_xact_lock')) {
            // a webhook grants X to u-1 and commits while we are waiting
            s.db.addSubscription({
              userId: 'u-1',
              tier: 'MONTHLY',
              startDate: NOW,
              endDate: at(30),
              totalDays: 30,
              remainingDays: 30,
              storeTransactionId: 'X',
              store: 'APP_STORE',
              productId: 'premium_1m',
            });
          }
          return original(...args);
        });
      const userUpdate = jest.spyOn(s.db.user, 'update');

      const attempt = inTx(s.db, (t) => s.service.reconcilePurchases(t, 'u-3', [rc('X')], at(1)));

      await expect(attempt).rejects.toThrow(PurchaseOwnerChangedError);
      expect(userUpdate).not.toHaveBeenCalled(); // neither u-1's layout nor expiry was touched
      expect(s.db.lockLog).toEqual(['u-3']); // u-1 was never locked out of order
      expect(expiry(s.db, 'u-1')).toEqual(expiryBefore);
    });

    it('does not lock a lower user after a higher one is already held (nested call): retryable 409, no lock taken', async () => {
      const s = setup();
      for (const id of ['u-1', 'u-3']) s.db.addUser(id);
      await grant(s, 'u-1', 'X', NOW);
      s.db.lockLog = [];

      const attempt = inTx(s.db, async (t) => {
        await s.service.lockUsers(t, ['u-3']); // outer work holds u-3
        return s.service.reconcilePurchases(t, 'u-3', [rc('X')], at(1)); // X is owned by u-1 < u-3
      });

      await expect(attempt).rejects.toThrow(PurchaseOwnerChangedError);
      expect(s.db.lockLog).toEqual(['u-3']);
    });

    it('a nested reconcile inside the outer locked set takes no further locks', async () => {
      const s = setup();
      for (const id of ['u-1', 'u-3']) s.db.addUser(id);
      await grant(s, 'u-1', 'X', NOW);
      s.db.lockLog = [];

      await inTx(s.db, async (t) => {
        await s.service.lockUsers(t, ['u-1', 'u-3']);
        return s.service.reconcilePurchases(t, 'u-3', [rc('X')], at(1));
      });

      expect(s.db.lockLog).toEqual(['u-1', 'u-3']);
      expect(row(s.db, 'X').userId).toBe('u-3');
    });

    it('fails with a retryable 409 when a purchase changed owner while waiting for the locks', async () => {
      const s = setup();
      for (const id of ['u-1', 'u-2', 'u-3']) s.db.addUser(id);
      await grant(s, 'u-2', 'X', NOW);
      const original = s.db.$queryRaw;
      let moved = false;
      s.db.$queryRaw = async (...args: unknown[]) => {
        const result = await original(...args);
        if (!moved) {
          moved = true; // a concurrent transfer commits while we waited
          row(s.db, 'X').userId = 'u-1';
        }
        return result;
      };

      const attempt = inTx(s.db, (t) => s.service.reconcilePurchases(t, 'u-3', [rc('X')], at(1)));

      await expect(attempt).rejects.toThrow(PurchaseOwnerChangedError);
      await expect(attempt).rejects.toThrow(ConflictException);
    });

    it('a refund that finds the pass moved to another owner under the lock fails retryably', async () => {
      const s = setup();
      s.db.addUser('u-1');
      s.db.addUser('u-2');
      await grant(s, 'u-2', 'X', NOW);
      const original = s.db.$queryRaw;
      s.db.$queryRaw = (...args: unknown[]) =>
        asPromise(() => {
          row(s.db, 'X').userId = 'u-1';
          return original(...args);
        });
      await expect(refund(s, 'X', at(1))).rejects.toThrow(PurchaseOwnerChangedError);
    });
  });

  /**
   * Model-based property test: random sequences of operations; after EVERY step the engine
   * must agree with an independent reference model of the entitlement.
   */
  describe('property: sum of live passes remaining = remaining entitlement', () => {
    function rng(seed: number) {
      let a = seed;
      return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    interface ModelPass {
      tx: string;
      rem: number;
      refunded: boolean;
      order: number;
    }

    it.each([1, 2, 3, 4, 5, 6, 7, 8])('seed %i', async (seed) => {
      const rand = rng(seed * 9973);
      const s = setup();
      s.db.addUser(U1);
      s.db.addUser(U2);

      let now = NOW.getTime();
      const model: ModelPass[] = [];
      let frozen = false;
      let freezesUsed = 0;
      let seq = 0;

      const consume = (ms: number) => {
        let left = ms;
        for (const p of model.filter((x) => !x.refunded).sort((a, b) => a.order - b.order)) {
          const take = Math.min(p.rem, left);
          p.rem -= take;
          left -= take;
        }
      };
      const total = () => model.filter((p) => !p.refunded).reduce((n, p) => n + p.rem, 0);

      const check = (label: string) => {
        const ctx = `seed ${seed} ${label}`;
        const live = s.db.rows(U1).filter((r) => r.status === 'ACTIVE' || r.status === 'FROZEN');
        const nowDate = new Date(now);
        const engineTotal = live.reduce((n, r) => n + passRemainingMs(r as any, nowDate), 0);
        expect({ ctx, v: engineTotal }).toEqual({ ctx, v: total() });

        if (frozen) {
          expect({ ctx, v: expiry(s.db) }).toEqual({ ctx, v: null });
        } else if (total() > 0) {
          expect({ ctx, v: expiry(s.db)!.getTime() - now }).toEqual({ ctx, v: total() });
        }

        // each pass keeps exactly its own time
        for (const p of model.filter((x) => !x.refunded && x.rem > 0)) {
          const r = s.db.rows(U1).find((x) => x.storeTransactionId === p.tx)!;
          expect({ ctx, tx: p.tx, v: passRemainingMs(r as any, nowDate) }).toEqual({
            ctx,
            tx: p.tx,
            v: p.rem,
          });
        }

        // live windows are back-to-back
        const ordered = [...live].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
        for (let i = 1; i < ordered.length; i += 1) {
          expect({ ctx, v: ordered[i]!.startDate.getTime() }).toEqual({
            ctx,
            v: ordered[i - 1]!.endDate.getTime(),
          });
        }
      };

      for (let step = 0; step < 120; step += 1) {
        const roll = rand();
        const when = new Date(now);
        if (roll < 0.3) {
          const dt = Math.floor(rand() * 12 * DAY_MS) + 1;
          now += dt;
          if (!frozen) consume(dt);
          check(`advance ${step}`);
        } else if (roll < 0.55) {
          const product = rand() < 0.5 ? 'premium_1m' : 'premium_3m';
          const tx = `tx-${++seq}`;
          await grant(s, U1, tx, when, product);
          model.push({
            tx,
            rem: (product === 'premium_1m' ? 30 : 90) * DAY_MS,
            refunded: false,
            order: seq,
          });
          check(`grant ${step}`);
        } else if (roll < 0.7) {
          const expectOk = !frozen && total() > 0 && freezesUsed < 5;
          if (expectOk) {
            await s.service.pause(U1, when);
            frozen = true;
            freezesUsed += 1;
          } else {
            await expect(s.service.pause(U1, when)).rejects.toThrow(ConflictException);
          }
          check(`pause ${step}`);
        } else if (roll < 0.85) {
          if (frozen) {
            await s.service.resume(U1, when);
            frozen = false;
          } else {
            await expect(s.service.resume(U1, when)).rejects.toThrow(ConflictException);
          }
          check(`resume ${step}`);
        } else if (model.length > 0) {
          const target = model[Math.floor(rand() * model.length)]!;
          await refund(s, target.tx, when);
          if (!target.refunded && target.rem >= 0) target.refunded = true;
          // nothing left to keep paused: the engine ends the pause with the last pass
          if (total() === 0) frozen = false;
          check(`refund ${step}`);
        }
      }
    });
  });
});

function rc(transactionId: string, extra: Record<string, unknown> = {}) {
  return {
    productId: 'premium_1m',
    transactionId,
    store: 'APP_STORE' as const,
    environment: 'PRODUCTION' as const,
    purchasedAt: NOW,
    ...extra,
  };
}
