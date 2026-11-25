/**
 * EntitlementService - stacking, refunds, pause/resume (freeze maths) and reconcile.
 * Uses an in-memory Prisma fake so the real read/modify/write sequences are exercised.
 */

import { ConflictException } from '@nestjs/common';
import { EntitlementService } from './entitlement.service';
import { FakePrisma } from '../testing/fake-prisma';
import { DAY_MS } from '../subscription.utils';

const NOW = new Date('2026-11-25T12:00:00.000Z');
const at = (days: number) => new Date(NOW.getTime() + days * DAY_MS);
const U1 = 'u1';
const U2 = 'u2';

function setup(env: Record<string, string> = {}) {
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

/** Runs `fn` like the webhook does: inside a transaction. */
const inTx = <T>(db: FakePrisma, fn: (tx: any) => Promise<T>) => db.$transaction(fn);

describe('EntitlementService', () => {
  describe('grantPurchase (stacking)', () => {
    it('grants a 30 day monthly pass to a FREE user', async () => {
      const { db, service } = setup();
      db.addUser(U1);

      const outcome = await inTx(db, (tx) => service.grantPurchase(tx, U1, purchase('tx1'), NOW));

      expect(outcome).toBe('granted');
      expect(db.users.get(U1)).toMatchObject({ subscriptionTier: 'MONTHLY', subscriptionExpires: at(30) });
      expect(db.rows(U1)).toHaveLength(1);
      expect(db.rows(U1)[0]).toMatchObject({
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
      const { db, service } = setup();
      db.addUser(U1);

      await inTx(db, (tx) => service.grantPurchase(tx, U1, purchase('tx1', 'premium_3m'), NOW));

      expect(db.users.get(U1)).toMatchObject({ subscriptionTier: 'QUARTERLY', subscriptionExpires: at(90) });
    });

    it('stacks onto an unexpired subscription: expiry + days', async () => {
      const { db, service } = setup();
      db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: at(10) });

      await inTx(db, (tx) => service.grantPurchase(tx, U1, purchase('tx2', 'premium_3m'), NOW));

      expect(db.users.get(U1)).toMatchObject({ subscriptionTier: 'QUARTERLY', subscriptionExpires: at(100) });
      expect(db.rows(U1)[0]).toMatchObject({ startDate: at(10), endDate: at(100) });
    });

    it('starts from now when the previous subscription already expired', async () => {
      const { db, service } = setup();
      db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: at(-5) });

      await inTx(db, (tx) => service.grantPurchase(tx, U1, purchase('tx3'), NOW));

      expect(db.users.get(U1)?.subscriptionExpires).toEqual(at(30));
    });

    it('is idempotent on the store transaction id', async () => {
      const { db, service } = setup();
      db.addUser(U1);

      await inTx(db, (tx) => service.grantPurchase(tx, U1, purchase('tx1'), NOW));
      const second = await inTx(db, (tx) => service.grantPurchase(tx, U1, purchase('tx1'), NOW));

      expect(second).toBe('duplicate');
      expect(db.rows(U1)).toHaveLength(1);
      expect(db.users.get(U1)?.subscriptionExpires).toEqual(at(30));
    });

    it('ignores unknown products and unknown users', async () => {
      const { db, service } = setup();
      db.addUser(U1);

      await expect(inTx(db, (tx) => service.grantPurchase(tx, U1, purchase('tx1', 'gold_forever'), NOW))).resolves.toBe(
        'unknown_product',
      );
      await expect(inTx(db, (tx) => service.grantPurchase(tx, 'ghost', purchase('tx2'), NOW))).resolves.toBe(
        'unknown_user',
      );
      expect(db.rows()).toHaveLength(0);
    });

    it('stores amount and a valid currency, falls back to the default otherwise', async () => {
      const { db, service } = setup();
      db.addUser(U1);

      await inTx(db, (tx) => service.grantPurchase(tx, U1, { ...purchase('tx1'), amount: 4.99, currency: 'usd' }, NOW));
      await inTx(db, (tx) => service.grantPurchase(tx, U1, { ...purchase('tx2'), currency: 'EURO' }, NOW));

      const [a, b] = db.rows(U1);
      expect(a).toMatchObject({ amount: 4.99, currency: 'USD' });
      expect(b).toMatchObject({ amount: null, currency: 'EUR' });
    });

    it('locks the user row before reading entitlement', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      await inTx(db, (tx) => service.grantPurchase(tx, U1, purchase('tx1'), NOW));
      expect(db.lockCalls).toBeGreaterThan(0);
    });

    it('resumes a paused subscription: saved days + new days', async () => {
      const { db, service } = setup();
      db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: null });
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(-20), endDate: at(10), totalDays: 30, remainingDays: 12,
        storeTransactionId: 'old', store: 'APP_STORE', productId: 'premium_1m',
        isFrozen: true, frozenAt: at(-1), status: 'FROZEN', freezeCount: 1,
      });

      await inTx(db, (tx) => service.grantPurchase(tx, U1, purchase('tx-new'), NOW));

      expect(db.users.get(U1)?.subscriptionExpires).toEqual(at(42));
      const old = db.rows(U1).find((r) => r.storeTransactionId === 'old');
      expect(old).toMatchObject({ isFrozen: false, frozenAt: null, status: 'ACTIVE' });
    });
  });

  describe('refundPurchase', () => {
    it('marks the only pass REFUNDED and ends premium', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      await inTx(db, (tx) => service.grantPurchase(tx, U1, purchase('tx1'), NOW));

      const outcome = await inTx(db, (tx) => service.refundPurchase(tx, 'tx1', at(1)));

      expect(outcome).toBe('refunded');
      expect(db.rows(U1)[0]?.status).toBe('REFUNDED');
      expect(db.users.get(U1)).toMatchObject({ subscriptionTier: 'FREE', subscriptionExpires: null });
    });

    it('removes only the unconsumed part of a refunded pass from stacked passes', async () => {
      const { db, service } = setup();
      db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: at(35) });
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(-25), endDate: at(5), totalDays: 30, remainingDays: 30,
        storeTransactionId: 'A', store: 'APP_STORE', productId: 'premium_1m',
      });
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(5), endDate: at(35), totalDays: 30, remainingDays: 30,
        storeTransactionId: 'B', store: 'APP_STORE', productId: 'premium_1m',
      });

      await inTx(db, (tx) => service.refundPurchase(tx, 'A', NOW));

      // A had 5 days left: B keeps its full 30 days counted from now... 35 - 5 = 30
      expect(db.users.get(U1)?.subscriptionExpires).toEqual(at(30));
      expect(db.rows(U1).find((r) => r.storeTransactionId === 'A')?.status).toBe('REFUNDED');
      expect(db.rows(U1).find((r) => r.storeTransactionId === 'B')?.status).toBe('ACTIVE');
    });

    it('does not cut into other passes when the refunded pass was fully consumed', async () => {
      const { db, service } = setup();
      db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: at(30) });
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(-60), endDate: at(-30), totalDays: 30, remainingDays: 30,
        storeTransactionId: 'old', store: 'APP_STORE', productId: 'premium_1m',
      });
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(0), endDate: at(30), totalDays: 30, remainingDays: 30,
        storeTransactionId: 'new', store: 'APP_STORE', productId: 'premium_1m',
      });

      await inTx(db, (tx) => service.refundPurchase(tx, 'old', NOW));

      expect(db.users.get(U1)?.subscriptionExpires).toEqual(at(30));
      expect(db.rows(U1).find((r) => r.storeTransactionId === 'old')?.status).toBe('REFUNDED');
    });

    it('is idempotent: refunding twice changes nothing the second time', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      await inTx(db, (tx) => service.grantPurchase(tx, U1, purchase('A'), NOW));
      await inTx(db, (tx) => service.grantPurchase(tx, U1, purchase('B'), NOW));

      await inTx(db, (tx) => service.refundPurchase(tx, 'A', NOW));
      const expiry = db.users.get(U1)?.subscriptionExpires;
      const second = await inTx(db, (tx) => service.refundPurchase(tx, 'A', NOW));

      expect(second).toBe('duplicate');
      expect(db.users.get(U1)?.subscriptionExpires).toEqual(expiry);
    });

    it('reports an unknown transaction', async () => {
      const { db, service } = setup();
      await expect(inTx(db, (tx) => service.refundPurchase(tx, 'nope', NOW))).resolves.toBe('unknown_transaction');
    });

    it('shortens the saved days when a non-anchor pass is refunded while paused', async () => {
      const { db, service } = setup();
      db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: null });
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(-20), endDate: at(10), totalDays: 30, remainingDays: 30,
        storeTransactionId: 'A', store: 'APP_STORE', productId: 'premium_1m',
      });
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(10), endDate: at(40), totalDays: 30, remainingDays: 40,
        storeTransactionId: 'B', store: 'APP_STORE', productId: 'premium_1m',
        isFrozen: true, frozenAt: at(-1), status: 'FROZEN', freezeCount: 1,
      });

      await inTx(db, (tx) => service.refundPurchase(tx, 'A', NOW));

      // A had 11 days left at the moment of the pause (end +10d vs frozenAt -1d)
      expect(db.rows(U1).find((r) => r.storeTransactionId === 'B')).toMatchObject({ isFrozen: true, remainingDays: 29 });
      expect(db.users.get(U1)?.subscriptionExpires).toBeNull();
    });

    it('moves the pause to another pass when the paused (anchor) pass is refunded', async () => {
      const { db, service } = setup();
      db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: null });
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(-20), endDate: at(10), totalDays: 30, remainingDays: 30,
        storeTransactionId: 'A', store: 'APP_STORE', productId: 'premium_1m',
      });
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(10), endDate: at(40), totalDays: 30, remainingDays: 40,
        storeTransactionId: 'B', store: 'APP_STORE', productId: 'premium_1m',
        isFrozen: true, frozenAt: at(-1), status: 'FROZEN', freezeCount: 1,
      });

      await inTx(db, (tx) => service.refundPurchase(tx, 'B', NOW));

      const a = db.rows(U1).find((r) => r.storeTransactionId === 'A');
      const b = db.rows(U1).find((r) => r.storeTransactionId === 'B');
      expect(b).toMatchObject({ status: 'REFUNDED', isFrozen: false });
      expect(a).toMatchObject({ isFrozen: true, status: 'FROZEN', remainingDays: 10 });
    });

    it('ends premium when the paused anchor pass is refunded and nothing remains', async () => {
      const { db, service } = setup();
      db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: null });
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(-20), endDate: at(10), totalDays: 30, remainingDays: 11,
        storeTransactionId: 'A', store: 'APP_STORE', productId: 'premium_1m',
        isFrozen: true, frozenAt: at(-1), status: 'FROZEN', freezeCount: 1,
      });

      await inTx(db, (tx) => service.refundPurchase(tx, 'A', NOW));

      expect(db.users.get(U1)).toMatchObject({ subscriptionTier: 'FREE', subscriptionExpires: null });
      expect(db.rows(U1)[0]).toMatchObject({ status: 'REFUNDED', isFrozen: false });
    });
  });

  describe('pause / resume (freeze maths)', () => {
    const activeUser = (db: FakePrisma, extra: Record<string, unknown> = {}) => {
      db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: at(10) });
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(-20), endDate: at(10), totalDays: 30, remainingDays: 30,
        storeTransactionId: 'A', store: 'APP_STORE', productId: 'premium_1m', ...extra,
      });
    };

    it('pause keeps the remaining days and clears the expiry (not premium while paused)', async () => {
      const { db, service } = setup();
      activeUser(db);

      await service.pause(U1, NOW);

      expect(db.users.get(U1)).toMatchObject({ subscriptionTier: 'MONTHLY', subscriptionExpires: null });
      expect(db.rows(U1)[0]).toMatchObject({
        isFrozen: true, status: 'FROZEN', frozenAt: NOW, remainingDays: 10, freezeCount: 1,
      });
    });

    it('rounds a started day up when pausing', async () => {
      const { db, service } = setup();
      db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: new Date(NOW.getTime() + 2.2 * DAY_MS) });
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(-28), endDate: new Date(NOW.getTime() + 2.2 * DAY_MS),
        totalDays: 30, remainingDays: 30, storeTransactionId: 'A', store: 'APP_STORE', productId: 'premium_1m',
      });

      await service.pause(U1, NOW);

      expect(db.rows(U1)[0]?.remainingDays).toBe(3);
    });

    it('resume sets expiry = now + saved days; pause then resume loses no days', async () => {
      const { db, service } = setup();
      activeUser(db);

      await service.pause(U1, NOW);
      const later = at(7);
      await service.resume(U1, later);

      expect(db.users.get(U1)?.subscriptionExpires).toEqual(new Date(later.getTime() + 10 * DAY_MS));
      expect(db.rows(U1)[0]).toMatchObject({ isFrozen: false, frozenAt: null, status: 'ACTIVE', freezeCount: 1 });
    });

    it('409 when pausing without active premium', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      await expect(service.pause(U1, NOW)).rejects.toThrow(ConflictException);
    });

    it('409 when the premium already expired', async () => {
      const { db, service } = setup();
      db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: at(-1) });
      await expect(service.pause(U1, NOW)).rejects.toThrow(ConflictException);
    });

    it('409 when already paused', async () => {
      const { db, service } = setup();
      activeUser(db);
      await service.pause(U1, NOW);
      await expect(service.pause(U1, NOW)).rejects.toThrow(ConflictException);
    });

    it('409 when all pauses are used (maxFreezes)', async () => {
      const { db, service } = setup();
      activeUser(db, { freezeCount: 5, maxFreezes: 5 });
      await expect(service.pause(U1, NOW)).rejects.toThrow(/all your pauses/);
      expect(db.users.get(U1)?.subscriptionExpires).toEqual(at(10));
    });

    it('409 when resuming a subscription that is not paused', async () => {
      const { db, service } = setup();
      activeUser(db);
      await expect(service.resume(U1, NOW)).rejects.toThrow(ConflictException);
    });

    it('counts pauses across all passes of the user', async () => {
      const { db, service } = setup();
      db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: at(10) });
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(-50), endDate: at(-20), totalDays: 30, remainingDays: 30,
        storeTransactionId: 'old', store: 'APP_STORE', productId: 'premium_1m', freezeCount: 3, status: 'EXPIRED',
      });
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(-20), endDate: at(10), totalDays: 30, remainingDays: 30,
        storeTransactionId: 'cur', store: 'APP_STORE', productId: 'premium_1m', freezeCount: 2,
      });
      await expect(service.pause(U1, NOW)).rejects.toThrow(ConflictException);
    });
  });

  describe('reconcilePurchases', () => {
    const rcPurchase = (transactionId: string, extra: Record<string, unknown> = {}) => ({
      productId: 'premium_1m',
      transactionId,
      store: 'APP_STORE' as const,
      environment: 'PRODUCTION' as const,
      purchasedAt: NOW,
      ...extra,
    });

    it('grants missing purchases once and skips the ones already owned', async () => {
      const { db, service } = setup();
      db.addUser(U1);

      const first = await inTx(db, (tx) => service.reconcilePurchases(tx, U1, [rcPurchase('a'), rcPurchase('b')], NOW));
      const second = await inTx(db, (tx) => service.reconcilePurchases(tx, U1, [rcPurchase('a'), rcPurchase('b')], NOW));

      expect(first).toEqual({ granted: 2, moved: 0 });
      expect(second).toEqual({ granted: 0, moved: 0 });
      expect(db.users.get(U1)?.subscriptionExpires).toEqual(at(60));
    });

    it('moves a purchase owned by another user together with its unconsumed days', async () => {
      const { db, service } = setup();
      db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: at(20) });
      db.addUser(U2);
      db.addSubscription({
        userId: U1, tier: 'MONTHLY', startDate: at(-10), endDate: at(20), totalDays: 30, remainingDays: 30,
        storeTransactionId: 'moved', store: 'APP_STORE', productId: 'premium_1m',
      });

      const result = await inTx(db, (tx) => service.reconcilePurchases(tx, U2, [rcPurchase('moved')], NOW));

      expect(result).toEqual({ granted: 0, moved: 1 });
      expect(db.rows(U2)).toHaveLength(1);
      expect(db.rows(U1)).toHaveLength(0);
      expect(db.users.get(U2)?.subscriptionExpires).toEqual(at(20));
      expect(db.users.get(U1)).toMatchObject({ subscriptionTier: 'FREE', subscriptionExpires: null });
    });

    it('skips SANDBOX purchases in production only', async () => {
      const sandbox = rcPurchase('sb', { environment: 'SANDBOX' });
      const prod = setup({ NODE_ENV: 'production' });
      prod.db.addUser(U1);
      const dev = setup({ NODE_ENV: 'development' });
      dev.db.addUser(U1);

      const inProd = await inTx(prod.db, (tx) => prod.service.reconcilePurchases(tx, U1, [sandbox], NOW));
      const inDev = await inTx(dev.db, (tx) => dev.service.reconcilePurchases(tx, U1, [sandbox], NOW));

      expect(inProd.granted).toBe(0);
      expect(prod.db.rows()).toHaveLength(0);
      expect(inDev.granted).toBe(1);
      expect(dev.db.rows()[0]?.environment).toBe('SANDBOX');
    });
  });
});
