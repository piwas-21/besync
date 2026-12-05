/**
 * RevenueCatWebhookService - event handling, idempotency, sandbox rejection, transfers.
 */

import { BadGatewayException, BadRequestException, Logger } from '@nestjs/common';
import { RevenueCatWebhookService } from './revenuecat-webhook.service';
import { EntitlementService, pendingRefundKey } from './entitlement.service';
import { FakePrisma } from '../testing/fake-prisma';
import { TransferOwnershipUncertainError } from './revenuecat-transfer';
import { DAY_MS } from '../subscription.utils';

import { asPromise } from '../../../common/async/as-promise';
const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';
const U3 = '33333333-3333-4333-8333-333333333333';
const DAY = DAY_MS;

function setup(env: Record<string, string> = {}, configured = true) {
  const db = new FakePrisma();
  const entitlement = new EntitlementService(db as any, { get: (k: string) => env[k] } as any);
  const revenueCat = {
    isConfigured: jest.fn().mockReturnValue(configured),
    getPurchases: jest.fn().mockResolvedValue([]),
  };
  const service = new RevenueCatWebhookService(db as any, entitlement, revenueCat as any);
  return { db, service, entitlement, revenueCat };
}

let eventSeq = 0;
const evt = (type: string, fields: Record<string, unknown> = {}) => ({
  api_version: '1.0',
  event: {
    id: `evt-${++eventSeq}`,
    type,
    app_user_id: U1,
    product_id: 'premium_1m',
    transaction_id: 'tx-1',
    store: 'APP_STORE',
    environment: 'PRODUCTION',
    ...fields,
  },
});

const expiryOf = (db: FakePrisma, id = U1) => db.users.get(id)?.subscriptionExpires as Date | null;

describe('RevenueCatWebhookService', () => {
  describe('NON_RENEWING_PURCHASE', () => {
    it('grants the pass and records the event id', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      const payload = evt('NON_RENEWING_PURCHASE', {
        price_in_purchased_currency: 4.99,
        currency: 'EUR',
      });

      const result = await service.handle(payload);

      expect(result).toEqual({ status: 'processed' });
      expect(db.users.get(U1)?.subscriptionTier).toBe('MONTHLY');
      const remaining = (expiryOf(db)!.getTime() - Date.now()) / DAY;
      expect(remaining).toBeGreaterThan(29.99);
      expect(remaining).toBeLessThanOrEqual(30);
      expect(db.rows(U1)[0]).toMatchObject({
        storeTransactionId: 'tx-1',
        amount: 4.99,
        currency: 'EUR',
      });
      expect(db.events.has(payload.event.id)).toBe(true);
    });

    it('is idempotent by event id (redelivery)', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      const payload = evt('NON_RENEWING_PURCHASE');

      await service.handle(payload);
      const expiry = expiryOf(db);
      const again = await service.handle(payload);

      expect(again).toEqual({ status: 'duplicate' });
      expect(db.rows(U1)).toHaveLength(1);
      expect(expiryOf(db)).toEqual(expiry);
    });

    it('is idempotent by transaction id (same purchase, new event id)', async () => {
      const { db, service } = setup();
      db.addUser(U1);

      await service.handle(evt('NON_RENEWING_PURCHASE'));
      const expiry = expiryOf(db);
      const again = await service.handle(evt('NON_RENEWING_PURCHASE'));

      expect(again).toEqual({ status: 'duplicate' });
      expect(db.rows(U1)).toHaveLength(1);
      expect(expiryOf(db)).toEqual(expiry);
    });

    it('stacks a second purchase onto the first', async () => {
      const { db, service } = setup();
      db.addUser(U1);

      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-a' }));
      await service.handle(
        evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-b', product_id: 'premium_3m' })
      );

      const days = (expiryOf(db)!.getTime() - Date.now()) / DAY;
      expect(days).toBeGreaterThan(119.99);
      expect(days).toBeLessThanOrEqual(120);
      expect(db.users.get(U1)?.subscriptionTier).toBe('QUARTERLY');
    });

    it('ignores an unknown user, an anonymous RevenueCat id and an unknown product (200, nothing written)', async () => {
      const { db, service } = setup();
      db.addUser(U1);

      const unknown = await service.handle(evt('NON_RENEWING_PURCHASE', { app_user_id: U2 }));
      const anonymous = await service.handle(
        evt('NON_RENEWING_PURCHASE', { app_user_id: '$RCAnonymousID:abc' })
      );
      const product = await service.handle(
        evt('NON_RENEWING_PURCHASE', { product_id: 'gold_forever' })
      );

      expect(unknown).toMatchObject({ status: 'ignored', reason: 'unknown_user' });
      expect(anonymous).toMatchObject({ status: 'ignored', reason: 'unknown_user' });
      expect(product).toMatchObject({ status: 'ignored' });
      expect(db.rows()).toHaveLength(0);
      expect(db.events.size).toBe(0);
    });

    it('maps MAC_APP_STORE to APP_STORE and ignores unsupported stores', async () => {
      const { db, service } = setup();
      db.addUser(U1);

      await service.handle(
        evt('NON_RENEWING_PURCHASE', { store: 'MAC_APP_STORE', transaction_id: 'mac' })
      );
      const stripe = await service.handle(
        evt('NON_RENEWING_PURCHASE', { store: 'STRIPE', transaction_id: 'st' })
      );

      expect(db.rows(U1)).toHaveLength(1);
      expect(db.rows(U1)[0]?.store).toBe('APP_STORE');
      expect(stripe.status).toBe('ignored');
    });

    it('rolls back everything (event id not recorded) when processing fails, so a retry works', async () => {
      const { db, service, entitlement } = setup();
      db.addUser(U1);
      const payload = evt('NON_RENEWING_PURCHASE');
      jest.spyOn(entitlement, 'grantPurchase').mockRejectedValueOnce(new Error('db down'));

      await expect(service.handle(payload)).rejects.toThrow('db down');
      expect(db.events.size).toBe(0);

      await expect(service.handle(payload)).resolves.toEqual({ status: 'processed' });
      expect(db.rows(U1)).toHaveLength(1);
    });

    it('treats a concurrent delivery of the same event id (unique violation on the event key) as duplicate', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      const payload = evt('NON_RENEWING_PURCHASE');
      jest
        .spyOn(db.paymentWebhookEvent, 'create')
        .mockRejectedValueOnce(Object.assign(new Error('unique'), { code: 'P2002' }));
      // The competing delivery has committed this event id by the time ours fails.
      const transaction = db.$transaction;
      db.$transaction = async (fn) => {
        try {
          return await transaction(fn);
        } catch (error) {
          db.events.set(payload.event.id, {
            id: payload.event.id,
            type: 'NON_RENEWING_PURCHASE',
            appUserId: U1,
          });
          throw error;
        }
      };

      await expect(service.handle(payload)).resolves.toEqual({ status: 'duplicate' });
      expect(db.rows()).toHaveLength(0);
    });

    it('any OTHER unique violation (e.g. a purchase insert racing another grant) fails so RevenueCat retries', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      const payload = evt('NON_RENEWING_PURCHASE');
      const unique = Object.assign(new Error('unique'), {
        code: 'P2002',
        meta: { target: ['store_transaction_id'] },
      });
      jest.spyOn(db.subscription, 'create').mockRejectedValueOnce(unique);

      await expect(service.handle(payload)).rejects.toBe(unique);
      expect(db.events.size).toBe(0); // rolled back: the retry is processed from scratch

      await expect(service.handle(payload)).resolves.toEqual({ status: 'processed' });
      expect(db.rows(U1)).toHaveLength(1);
    });

    it('a pending-refund insert racing a grant (unique violation) is a 5xx, not a duplicate', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      const unique = Object.assign(new Error('unique'), { code: 'P2002' });
      jest.spyOn(db.subscription, 'create').mockRejectedValueOnce(unique);
      const cancel = evt('CANCELLATION', { transaction_id: 'racing' });

      await expect(service.handle(cancel)).rejects.toBe(unique);
      expect(db.events.size).toBe(0);

      // the retry sees the grant that won the race and refunds it
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'racing' }));
      await expect(service.handle(cancel)).resolves.toEqual({ status: 'processed' });
      expect(db.rows(U1)[0]?.status).toBe('REFUNDED');
    });
  });

  describe('late webhook and at-most-once grants', () => {
    it('a late webhook (purchased_at_ms long ago) gets the full 30 days', async () => {
      const { db, service } = setup();
      db.addUser(U1);

      await service.handle(
        evt('NON_RENEWING_PURCHASE', { purchased_at_ms: Date.now() - 10 * DAY })
      );

      const days = (expiryOf(db)!.getTime() - Date.now()) / DAY;
      expect(days).toBeGreaterThan(29.99);
      expect(days).toBeLessThanOrEqual(30);
    });

    it('the same store transaction granted to a second account after the first was deleted: 200 duplicate, 0 days', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      db.addUser(U2);
      await service.handle(
        evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-once', app_user_id: U1 })
      );
      db.subscriptions.clear(); // account deletion removes the ledger rows, the txn: marker stays
      db.users.delete(U1);

      const again = await service.handle(
        evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-once', app_user_id: U2 })
      );

      expect(again).toEqual({ status: 'duplicate' });
      expect(db.rows()).toHaveLength(0);
      expect(db.users.get(U2)).toMatchObject({
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
    });

    it('a purchase while paused keeps the user paused', async () => {
      const { db, service, entitlement } = setup();
      db.addUser(U1);
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-a' }));
      await entitlement.pause(U1);

      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-b' }));

      expect(db.users.get(U1)).toMatchObject({ subscriptionExpires: null });
      expect(db.rows(U1).every((r) => r.status === 'FROZEN' && r.isFrozen)).toBe(true);
    });
  });

  describe('SANDBOX environment', () => {
    it('is ignored (200, no changes) in production', async () => {
      const { db, service } = setup({ NODE_ENV: 'production' });
      db.addUser(U1);

      const result = await service.handle(evt('NON_RENEWING_PURCHASE', { environment: 'SANDBOX' }));

      expect(result).toEqual({ status: 'ignored', reason: 'sandbox_in_production' });
      expect(db.rows()).toHaveLength(0);
      expect(db.users.get(U1)?.subscriptionTier).toBe('FREE');
      expect(db.events.size).toBe(0);
    });

    it('is processed outside production and stored as SANDBOX', async () => {
      const { db, service } = setup({ NODE_ENV: 'development' });
      db.addUser(U1);

      const result = await service.handle(evt('NON_RENEWING_PURCHASE', { environment: 'SANDBOX' }));

      expect(result.status).toBe('processed');
      expect(db.rows(U1)[0]?.environment).toBe('SANDBOX');
    });

    it.each([['staging'], [undefined]])(
      'is ignored when NODE_ENV is %s (default is to reject)',
      async (nodeEnv) => {
        const { db, service } = setup(nodeEnv ? { NODE_ENV: nodeEnv } : {});
        db.addUser(U1);
        const result = await service.handle(
          evt('NON_RENEWING_PURCHASE', { environment: 'SANDBOX' })
        );
        expect(result).toEqual({ status: 'ignored', reason: 'sandbox_in_production' });
        expect(db.rows()).toHaveLength(0);
      }
    );

    it('is accepted in production only with REVENUECAT_ALLOW_SANDBOX=true', async () => {
      const { db, service } = setup({ NODE_ENV: 'production', REVENUECAT_ALLOW_SANDBOX: 'true' });
      db.addUser(U1);
      const result = await service.handle(evt('NON_RENEWING_PURCHASE', { environment: 'SANDBOX' }));
      expect(result.status).toBe('processed');
      expect(db.rows(U1)[0]?.environment).toBe('SANDBOX');
    });

    it('PRODUCTION events are processed in production', async () => {
      const { db, service } = setup({ NODE_ENV: 'production' });
      db.addUser(U1);
      await expect(service.handle(evt('NON_RENEWING_PURCHASE'))).resolves.toEqual({
        status: 'processed',
      });
    });
  });

  describe('CANCELLATION (refund)', () => {
    it('marks the pass REFUNDED and recomputes the expiry; replay is a duplicate', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-a' }));
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-b' }));

      const cancel = evt('CANCELLATION', {
        transaction_id: 'tx-b',
        cancel_reason: 'CUSTOMER_SUPPORT',
      });
      const result = await service.handle(cancel);

      expect(result).toEqual({ status: 'processed' });
      expect(db.rows(U1).find((r) => r.storeTransactionId === 'tx-b')?.status).toBe('REFUNDED');
      const days = (expiryOf(db)!.getTime() - Date.now()) / DAY;
      expect(days).toBeGreaterThan(29.99);
      expect(days).toBeLessThanOrEqual(30);

      const replay = await service.handle(cancel);
      expect(replay).toEqual({ status: 'duplicate' });
      expect(expiryOf(db)).toBeTruthy();
    });

    it('refunding the only pass ends premium', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      await service.handle(evt('NON_RENEWING_PURCHASE'));

      await service.handle(evt('CANCELLATION'));

      expect(db.users.get(U1)).toMatchObject({
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
    });

    it('a refund that arrives BEFORE its purchase is recorded as pending; the later purchase is never granted', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      const cancel = evt('CANCELLATION', { transaction_id: 'early' });

      const result = await service.handle(cancel);

      expect(result).toEqual({ status: 'processed', reason: 'pending_refund' });
      expect(db.events.has(cancel.event.id)).toBe(true);
      expect(db.rows(U1)[0]).toMatchObject({
        storeTransactionId: 'early',
        status: 'REFUNDED',
        totalDays: 0,
      });

      const later = await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'early' }));

      expect(later).toEqual({ status: 'duplicate' });
      expect(db.users.get(U1)).toMatchObject({
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
      expect(db.rows(U1)).toHaveLength(1);
    });

    it.each([
      ['an anonymous RevenueCat id', '$RCAnonymousID:abc'],
      ['a non-UUID id', 'some-legacy-user'],
      ['an unknown user', U2],
    ])('a refund for %s is recorded as pending by transaction id', async (_label, appUserId) => {
      const { db, service } = setup();
      db.addUser(U1);
      const cancel = evt('CANCELLATION', { transaction_id: 'never-seen', app_user_id: appUserId });

      const result = await service.handle(cancel);

      expect(result).toEqual({ status: 'processed', reason: 'pending_refund' });
      expect(db.events.has(cancel.event.id)).toBe(true);
      expect(db.events.get(pendingRefundKey('never-seen'))).toMatchObject({
        type: 'PENDING_REFUND',
        appUserId,
      });
      expect(db.rows()).toHaveLength(0);
      await expect(service.handle(cancel)).resolves.toEqual({ status: 'duplicate' });
    });

    it('a later alias / purchase webhook for an anonymously refunded transaction is never granted', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      await service.handle(
        evt('CANCELLATION', { transaction_id: 'anon-tx', app_user_id: '$RCAnonymousID:abc' })
      );

      const later = await service.handle(
        evt('NON_RENEWING_PURCHASE', { transaction_id: 'anon-tx', app_user_id: U1 })
      );

      expect(later).toEqual({ status: 'duplicate' });
      expect(db.rows()).toHaveLength(0);
      expect(db.users.get(U1)).toMatchObject({
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
    });

    it('a /sync or TRANSFER reconcile of an anonymously refunded transaction is never granted either', async () => {
      const { db, service, revenueCat } = setup();
      db.addUser(U1);
      await service.handle(
        evt('CANCELLATION', { transaction_id: 'anon-tx', app_user_id: '$RCAnonymousID:abc' })
      );
      revenueCat.getPurchases.mockResolvedValue([
        {
          productId: 'premium_1m',
          transactionId: 'anon-tx',
          store: 'APP_STORE',
          environment: 'PRODUCTION',
          purchasedAt: new Date(),
        },
      ]);

      await service.handle(
        evt('TRANSFER', { transferred_from: ['$RCAnonymousID:abc'], transferred_to: [U1] })
      );

      expect(db.rows()).toHaveLength(0);
      expect(db.users.get(U1)?.subscriptionTier).toBe('FREE');
    });

    it('still ignores a refund without a transaction id or with an unknown product', async () => {
      const { db, service } = setup();
      await expect(
        service.handle(evt('CANCELLATION', { transaction_id: undefined }))
      ).resolves.toMatchObject({ status: 'ignored' });
      await expect(
        service.handle(evt('CANCELLATION', { product_id: 'gold_forever' }))
      ).resolves.toMatchObject({ status: 'ignored' });
      expect(db.events.size).toBe(0);
    });
  });

  describe('TRANSFER', () => {
    const rc = (transactionId: string) => ({
      productId: 'premium_1m',
      transactionId,
      store: 'APP_STORE' as const,
      environment: 'PRODUCTION' as const,
      purchasedAt: new Date(),
    });

    it('grants purchases to the receiving user (anonymous sender)', async () => {
      const { db, service, revenueCat } = setup();
      db.addUser(U1);
      revenueCat.getPurchases.mockResolvedValue([rc('anon-tx')]);

      const result = await service.handle(
        evt('TRANSFER', { transferred_from: ['$RCAnonymousID:abc'], transferred_to: [U1] })
      );

      expect(result).toEqual({ status: 'processed' });
      expect(revenueCat.getPurchases).toHaveBeenCalledTimes(1);
      expect(revenueCat.getPurchases).toHaveBeenCalledWith(U1);
      expect(db.rows(U1)).toHaveLength(1);
      expect(db.users.get(U1)?.subscriptionTier).toBe('MONTHLY');
    });

    it('moves a pass between two of our users and takes it away from the sender', async () => {
      const { db, service, revenueCat } = setup();
      db.addUser(U1);
      db.addUser(U2);
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-move' }));
      revenueCat.getPurchases.mockImplementation((id: string) =>
        asPromise(() => (id === U2 ? [rc('tx-move')] : []))
      );

      await service.handle(evt('TRANSFER', { transferred_from: [U1], transferred_to: [U2] }));

      expect(db.rows(U1)).toHaveLength(0);
      expect(db.rows(U2)).toHaveLength(1);
      expect(db.users.get(U1)).toMatchObject({
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
      const days = (expiryOf(db, U2)!.getTime() - Date.now()) / DAY;
      expect(days).toBeGreaterThan(29.9);
    });

    it('revokes a pass that left the sender without a known new owner', async () => {
      const { db, service, revenueCat } = setup();
      db.addUser(U1);
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-gone' }));
      revenueCat.getPurchases.mockResolvedValue([]);

      await service.handle(
        evt('TRANSFER', { transferred_from: [U1], transferred_to: ['$RCAnonymousID:x'] })
      );

      expect(db.rows(U1)[0]?.status).toBe('EXPIRED');
      expect(db.users.get(U1)).toMatchObject({
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
    });

    it('keeps the paid pass when the reads straddle the transfer (receiver before, sender after)', async () => {
      const { db, service, revenueCat } = setup();
      db.addUser(U1);
      db.addUser(U2);
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-straddle' }));
      // Neither snapshot has the purchase: the receiver was read before the move, the sender after.
      revenueCat.getPurchases.mockResolvedValue([]);
      const transfer = evt('TRANSFER', { transferred_from: [U1], transferred_to: [U2] });
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      await expect(service.handle(transfer)).rejects.toBeInstanceOf(
        TransferOwnershipUncertainError
      );

      expect(db.rows(U1)[0]?.status).toBe('ACTIVE');
      expect(db.users.get(U1)?.subscriptionTier).toBe('MONTHLY');
      expect(db.rows(U2)).toHaveLength(0);
      expect(db.events.has(transfer.event.id)).toBe(false); // not consumed: RevenueCat redelivers
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining(
          `TRANSFER event ${transfer.event.id}: ownership unclear for tx-straddle`
        )
      );
      warn.mockRestore();

      // The redelivery reads a settled RevenueCat: the receiver owns the pass.
      revenueCat.getPurchases.mockImplementation((id: string) =>
        asPromise(() => (id === U2 ? [rc('tx-straddle')] : []))
      );
      await expect(service.handle(transfer)).resolves.toEqual({ status: 'processed' });

      expect(db.rows(U1)).toHaveLength(0);
      expect(db.rows(U2)[0]?.status).toBe('ACTIVE');
      expect(db.users.get(U2)?.subscriptionTier).toBe('MONTHLY');
      expect(db.users.get(U1)?.subscriptionTier).toBe('FREE');
    });

    it('reads the senders before the receivers, so a move between the reads is seen by the receiver', async () => {
      const { db, service, revenueCat } = setup();
      db.addUser(U1);
      db.addUser(U2);
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-race' }));
      // RevenueCat answers the sender slowly and moves the purchase right after the first read
      // it answers. Concurrent reads would see the receiver before the move, the sender after.
      let moved = false;
      const answered: string[] = [];
      revenueCat.getPurchases.mockImplementation(async (id: string) => {
        if (id === U1) await new Promise((resolve) => setImmediate(resolve));
        answered.push(id);
        const owner = moved ? U2 : U1;
        moved = true;
        return id === owner ? [rc('tx-race')] : [];
      });

      await service.handle(evt('TRANSFER', { transferred_from: [U1], transferred_to: [U2] }));

      expect(answered).toEqual([U1, U2]);
      expect(db.rows(U1)).toHaveLength(0);
      expect(db.rows(U2)[0]?.status).toBe('ACTIVE');
    });

    it('keeps the pass when a tracked receiver lists a different purchase', async () => {
      const { db, service, revenueCat } = setup();
      db.addUser(U1);
      db.addUser(U2);
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-mine' }));
      revenueCat.getPurchases.mockImplementation((id: string) =>
        asPromise(() => (id === U2 ? [rc('tx-other')] : []))
      );

      await expect(
        service.handle(evt('TRANSFER', { transferred_from: [U1], transferred_to: [U2] }))
      ).rejects.toBeInstanceOf(TransferOwnershipUncertainError);

      expect(db.rows(U1)[0]?.status).toBe('ACTIVE');
      expect(db.rows(U2)).toHaveLength(0);
    });

    it('a pass transferred away and transferred back regains its unconsumed time (TRANSFER both ways)', async () => {
      const { db, service, revenueCat } = setup();
      db.addUser(U1);
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-away' }));
      revenueCat.getPurchases.mockResolvedValue([]);
      await service.handle(
        evt('TRANSFER', { transferred_from: [U1], transferred_to: ['$RCAnonymousID:x'] })
      );
      expect(db.users.get(U1)?.subscriptionTier).toBe('FREE');

      revenueCat.getPurchases.mockResolvedValue([rc('tx-away')]);
      await service.handle(
        evt('TRANSFER', { transferred_from: ['$RCAnonymousID:x'], transferred_to: [U1] })
      );

      const days = (expiryOf(db)!.getTime() - Date.now()) / DAY;
      expect(days).toBeGreaterThan(29.9);
      expect(db.rows(U1)[0]?.status).toBe('ACTIVE');
    });

    it('locks the involved users in sorted id order before touching them', async () => {
      const { db, service, revenueCat } = setup();
      db.addUser(U1);
      db.addUser(U2);
      revenueCat.getPurchases.mockResolvedValue([]);

      await service.handle(evt('TRANSFER', { transferred_from: [U2], transferred_to: [U1] }));

      expect(db.lockLog.slice(0, 2)).toEqual([U1, U2]);
    });

    it('locks senders, receivers AND the current owners of the reconciled purchases in one sorted pass', async () => {
      const { db, service, revenueCat } = setup();
      for (const id of [U1, U2, U3]) db.addUser(id);
      // U1 (lowest id) owns the purchase that the receiver U3 now claims; U2 is the (empty) sender.
      await service.handle(
        evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-owned-by-u1', app_user_id: U1 })
      );
      db.lockLog = [];
      revenueCat.getPurchases.mockImplementation((id: string) =>
        asPromise(() => (id === U3 ? [rc('tx-owned-by-u1')] : []))
      );

      await service.handle(evt('TRANSFER', { transferred_from: [U2], transferred_to: [U3] }));

      expect(db.lockLog.slice(0, 3)).toEqual([U1, U2, U3]);
      expect([...new Set(db.lockLog)]).toEqual([U1, U2, U3]); // nobody is locked out of order later
      expect(db.rows(U3)).toHaveLength(1);
    });

    it('takes the advisory locks of the receiver purchases, not the sender ones, in one statement, after the user locks, before any reconcile', async () => {
      const { db, service, entitlement, revenueCat } = setup();
      db.addUser(U1);
      db.addUser(U2);
      db.addUser(U3);
      revenueCat.getPurchases.mockImplementation((id: string) =>
        asPromise(() =>
          id === U1
            ? [rc('tx-z'), rc('tx-a')]
            : id === U2
              ? [rc('tx-m'), rc('tx-a')]
              : [rc('tx-sender-only')]
        )
      );
      const advisory = jest.spyOn(db, '$queryRaw');
      const lockOwners = jest.spyOn(entitlement, 'lockPurchaseOwners');
      const lockAll = jest.spyOn(entitlement, 'lockUngrantedPurchases');
      const keysAtReconcile: string[][] = [];
      const reconcile = entitlement.reconcilePurchases.bind(entitlement);
      jest.spyOn(entitlement, 'reconcilePurchases').mockImplementation((...args) => {
        keysAtReconcile.push([...db.advisoryLog]);
        return reconcile(...args);
      });

      await service.handle(evt('TRANSFER', { transferred_from: [U3], transferred_to: [U1, U2] }));

      const advisoryStatements = advisory.mock.calls.filter(([strings]) =>
        (strings as unknown as readonly string[]).join('?').includes('pg_advisory_xact_lock')
      );
      expect(advisoryStatements).toHaveLength(1);
      const all = ['tx-a', 'tx-m', 'tx-z'].map(pendingRefundKey);
      expect(db.advisoryLog).toEqual(all);
      expect(db.advisoryLog).not.toContain(pendingRefundKey('tx-sender-only'));
      expect(keysAtReconcile).toEqual([all, all]);
      expect(lockAll).toHaveBeenCalledTimes(1);
      expect(lockOwners.mock.invocationCallOrder[0]).toBeLessThan(
        lockAll.mock.invocationCallOrder[0]!
      );
      expect(db.rows(U1).length + db.rows(U2).length).toBe(3);
    });

    it('is idempotent by event id', async () => {
      const { db, service, revenueCat } = setup();
      db.addUser(U1);
      revenueCat.getPurchases.mockResolvedValue([rc('t1')]);
      const transfer = evt('TRANSFER', { transferred_from: [], transferred_to: [U1] });

      await service.handle(transfer);
      const again = await service.handle(transfer);

      expect(again).toEqual({ status: 'duplicate' });
      expect(db.rows(U1)).toHaveLength(1);
    });

    it('is a no-op without a RevenueCat REST key, and for users that are not ours', async () => {
      const unconfigured = setup({}, false);
      unconfigured.db.addUser(U1);
      await expect(
        unconfigured.service.handle(evt('TRANSFER', { transferred_from: [], transferred_to: [U1] }))
      ).resolves.toMatchObject({ status: 'ignored', reason: 'revenuecat_not_configured' });

      const { service } = setup();
      await expect(
        service.handle(
          evt('TRANSFER', {
            transferred_from: ['$RCAnonymousID:a'],
            transferred_to: ['$RCAnonymousID:b'],
          })
        )
      ).resolves.toMatchObject({ status: 'ignored', reason: 'no_known_users' });
    });

    it('fails (so RevenueCat retries) when RevenueCat cannot be reached, recording nothing', async () => {
      const { db, service, revenueCat } = setup();
      db.addUser(U1);
      revenueCat.getPurchases.mockRejectedValue(new BadGatewayException('down'));

      await expect(
        service.handle(evt('TRANSFER', { transferred_from: [], transferred_to: [U1] }))
      ).rejects.toThrow(BadGatewayException);
      expect(db.events.size).toBe(0);
    });
  });

  describe('canonical user ids', () => {
    const A = 'abcdefab-cdef-4abc-8def-abcdefabcdef';
    const B = 'fedcbafe-dcba-4fed-8cba-fedcbafedcba';
    const mixed = (id: string) => id.slice(0, 4).toUpperCase() + id.slice(4);
    const rc = (transactionId: string) => ({
      productId: 'premium_1m',
      transactionId,
      store: 'APP_STORE' as const,
      environment: 'PRODUCTION' as const,
      purchasedAt: new Date(),
    });

    it('locks and reconciles the users of a TRANSFER in lowercase, once each', async () => {
      const { db, service, entitlement, revenueCat } = setup();
      db.addUser(A);
      db.addUser(B);
      revenueCat.getPurchases.mockResolvedValue([rc('tx-case')]);
      const lock = jest.spyOn(entitlement, 'lockPurchaseOwners');
      const reconcile = jest.spyOn(entitlement, 'reconcilePurchases');

      const result = await service.handle(
        evt('TRANSFER', {
          transferred_from: [A.toUpperCase(), mixed(A)],
          transferred_to: [mixed(B), B.toUpperCase()],
        })
      );

      expect(result).toEqual({ status: 'processed' });
      expect(lock.mock.calls[0]?.[1]).toEqual([A, B]);
      expect(revenueCat.getPurchases.mock.calls.map(([id]) => id)).toEqual([A, B]);
      expect(reconcile).toHaveBeenCalledTimes(1);
      expect(reconcile.mock.calls[0]?.[1]).toBe(B);
      expect(db.rows(B)).toHaveLength(1);
    });

    it('uses a mixed-case app_user_id in lowercase for a purchase', async () => {
      const { db, service } = setup();
      db.addUser(A);

      const result = await service.handle(
        evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-upper', app_user_id: A.toUpperCase() })
      );

      expect(result).toEqual({ status: 'processed' });
      expect(db.rows(A)).toHaveLength(1);
      expect([...db.events.values()][0]).toMatchObject({ appUserId: A });
    });

    it('attributes a refund that arrives first to the lowercase user', async () => {
      const { db, service } = setup();
      db.addUser(A);

      await service.handle(
        evt('CANCELLATION', { transaction_id: 'tx-early', app_user_id: mixed(A) })
      );

      expect(db.rows(A)).toHaveLength(1);
      expect(db.rows(A)[0]).toMatchObject({ status: 'REFUNDED', userId: A });
    });
  });

  describe('other event types', () => {
    it.each([
      'TEST',
      'RENEWAL',
      'INITIAL_PURCHASE',
      'EXPIRATION',
      'BILLING_ISSUE',
      'SOMETHING_NEW',
    ])('%s is a 200 no-op', async (type) => {
      const { db, service } = setup();
      db.addUser(U1);

      const result = await service.handle(evt(type));

      expect(result.status).toBe('ignored');
      expect(db.rows()).toHaveLength(0);
      expect(db.users.get(U1)?.subscriptionTier).toBe('FREE');
      expect(db.events.size).toBe(0);
    });
  });

  describe('payload validation', () => {
    it.each([
      [null],
      [{}],
      [{ event: 'x' }],
      [{ event: { type: 'TEST' } }],
      [{ event: { id: 'e1' } }],
    ])('rejects malformed payload %j with 400', async (payload) => {
      const { service } = setup();
      await expect(service.handle(payload)).rejects.toThrow(BadRequestException);
    });

    it('accepts unknown extra fields (RevenueCat adds fields over time)', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      const payload = evt('NON_RENEWING_PURCHASE', { brand_new_field: { nested: true } });
      await expect(service.handle(payload)).resolves.toEqual({ status: 'processed' });
    });
  });
});
