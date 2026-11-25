/**
 * RevenueCatWebhookService - event handling, idempotency, sandbox rejection, transfers.
 */

import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { RevenueCatWebhookService } from './revenuecat-webhook.service';
import { EntitlementService } from './entitlement.service';
import { FakePrisma } from '../testing/fake-prisma';
import { DAY_MS } from '../subscription.utils';

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';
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
      const payload = evt('NON_RENEWING_PURCHASE', { price_in_purchased_currency: 4.99, currency: 'EUR' });

      const result = await service.handle(payload);

      expect(result).toEqual({ status: 'processed' });
      expect(db.users.get(U1)?.subscriptionTier).toBe('MONTHLY');
      const remaining = (expiryOf(db)!.getTime() - Date.now()) / DAY;
      expect(remaining).toBeGreaterThan(29.99);
      expect(remaining).toBeLessThanOrEqual(30);
      expect(db.rows(U1)[0]).toMatchObject({ storeTransactionId: 'tx-1', amount: 4.99, currency: 'EUR' });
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
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-b', product_id: 'premium_3m' }));

      const days = (expiryOf(db)!.getTime() - Date.now()) / DAY;
      expect(days).toBeGreaterThan(119.99);
      expect(days).toBeLessThanOrEqual(120);
      expect(db.users.get(U1)?.subscriptionTier).toBe('QUARTERLY');
    });

    it('ignores an unknown user, an anonymous RevenueCat id and an unknown product (200, nothing written)', async () => {
      const { db, service } = setup();
      db.addUser(U1);

      const unknown = await service.handle(evt('NON_RENEWING_PURCHASE', { app_user_id: U2 }));
      const anonymous = await service.handle(evt('NON_RENEWING_PURCHASE', { app_user_id: '$RCAnonymousID:abc' }));
      const product = await service.handle(evt('NON_RENEWING_PURCHASE', { product_id: 'gold_forever' }));

      expect(unknown).toMatchObject({ status: 'ignored', reason: 'unknown_user' });
      expect(anonymous).toMatchObject({ status: 'ignored', reason: 'unknown_user' });
      expect(product).toMatchObject({ status: 'ignored' });
      expect(db.rows()).toHaveLength(0);
      expect(db.events.size).toBe(0);
    });

    it('maps MAC_APP_STORE to APP_STORE and ignores unsupported stores', async () => {
      const { db, service } = setup();
      db.addUser(U1);

      await service.handle(evt('NON_RENEWING_PURCHASE', { store: 'MAC_APP_STORE', transaction_id: 'mac' }));
      const stripe = await service.handle(evt('NON_RENEWING_PURCHASE', { store: 'STRIPE', transaction_id: 'st' }));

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

    it('treats a concurrent duplicate insert (unique violation) as duplicate', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      jest
        .spyOn(db.paymentWebhookEvent, 'create')
        .mockRejectedValueOnce(Object.assign(new Error('unique'), { code: 'P2002' }));

      await expect(service.handle(evt('NON_RENEWING_PURCHASE'))).resolves.toEqual({ status: 'duplicate' });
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

    it.each([['staging'], [undefined]])('is ignored when NODE_ENV is %s (default is to reject)', async (nodeEnv) => {
      const { db, service } = setup(nodeEnv ? { NODE_ENV: nodeEnv } : {});
      db.addUser(U1);
      const result = await service.handle(evt('NON_RENEWING_PURCHASE', { environment: 'SANDBOX' }));
      expect(result).toEqual({ status: 'ignored', reason: 'sandbox_in_production' });
      expect(db.rows()).toHaveLength(0);
    });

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
      await expect(service.handle(evt('NON_RENEWING_PURCHASE'))).resolves.toEqual({ status: 'processed' });
    });
  });

  describe('CANCELLATION (refund)', () => {
    it('marks the pass REFUNDED and recomputes the expiry; replay is a duplicate', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-a' }));
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-b' }));

      const cancel = evt('CANCELLATION', { transaction_id: 'tx-b', cancel_reason: 'CUSTOMER_SUPPORT' });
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

      expect(db.users.get(U1)).toMatchObject({ subscriptionTier: 'FREE', subscriptionExpires: null });
    });

    it('a refund that arrives BEFORE its purchase is recorded as pending; the later purchase is never granted', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      const cancel = evt('CANCELLATION', { transaction_id: 'early' });

      const result = await service.handle(cancel);

      expect(result).toEqual({ status: 'processed', reason: 'pending_refund' });
      expect(db.events.has(cancel.event.id)).toBe(true);
      expect(db.rows(U1)[0]).toMatchObject({ storeTransactionId: 'early', status: 'REFUNDED', totalDays: 0 });

      const later = await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'early' }));

      expect(later).toEqual({ status: 'duplicate' });
      expect(db.users.get(U1)).toMatchObject({ subscriptionTier: 'FREE', subscriptionExpires: null });
      expect(db.rows(U1)).toHaveLength(1);
    });

    it('a refund that cannot be attributed (unknown user) is a 200 no-op and the event is not recorded', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      const cancel = evt('CANCELLATION', { transaction_id: 'never-seen', app_user_id: U2 });

      const result = await service.handle(cancel);

      expect(result).toMatchObject({ status: 'ignored', reason: 'unknown_transaction' });
      expect(db.events.has(cancel.event.id)).toBe(false);
      expect(db.rows()).toHaveLength(0);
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
        evt('TRANSFER', { transferred_from: ['$RCAnonymousID:abc'], transferred_to: [U1] }),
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
      revenueCat.getPurchases.mockImplementation(async (id: string) => (id === U2 ? [rc('tx-move')] : []));

      await service.handle(evt('TRANSFER', { transferred_from: [U1], transferred_to: [U2] }));

      expect(db.rows(U1)).toHaveLength(0);
      expect(db.rows(U2)).toHaveLength(1);
      expect(db.users.get(U1)).toMatchObject({ subscriptionTier: 'FREE', subscriptionExpires: null });
      const days = (expiryOf(db, U2)!.getTime() - Date.now()) / DAY;
      expect(days).toBeGreaterThan(29.9);
    });

    it('revokes a pass that left the sender without a known new owner', async () => {
      const { db, service, revenueCat } = setup();
      db.addUser(U1);
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-gone' }));
      revenueCat.getPurchases.mockResolvedValue([]);

      await service.handle(evt('TRANSFER', { transferred_from: [U1], transferred_to: ['$RCAnonymousID:x'] }));

      expect(db.rows(U1)[0]?.status).toBe('EXPIRED');
      expect(db.users.get(U1)).toMatchObject({ subscriptionTier: 'FREE', subscriptionExpires: null });
    });

    it('a pass transferred away and transferred back regains its unconsumed time (TRANSFER both ways)', async () => {
      const { db, service, revenueCat } = setup();
      db.addUser(U1);
      await service.handle(evt('NON_RENEWING_PURCHASE', { transaction_id: 'tx-away' }));
      revenueCat.getPurchases.mockResolvedValue([]);
      await service.handle(evt('TRANSFER', { transferred_from: [U1], transferred_to: ['$RCAnonymousID:x'] }));
      expect(db.users.get(U1)?.subscriptionTier).toBe('FREE');

      revenueCat.getPurchases.mockResolvedValue([rc('tx-away')]);
      await service.handle(evt('TRANSFER', { transferred_from: ['$RCAnonymousID:x'], transferred_to: [U1] }));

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
        unconfigured.service.handle(evt('TRANSFER', { transferred_from: [], transferred_to: [U1] })),
      ).resolves.toMatchObject({ status: 'ignored', reason: 'revenuecat_not_configured' });

      const { service } = setup();
      await expect(
        service.handle(evt('TRANSFER', { transferred_from: ['$RCAnonymousID:a'], transferred_to: ['$RCAnonymousID:b'] })),
      ).resolves.toMatchObject({ status: 'ignored', reason: 'no_known_users' });
    });

    it('fails (so RevenueCat retries) when RevenueCat cannot be reached, recording nothing', async () => {
      const { db, service, revenueCat } = setup();
      db.addUser(U1);
      revenueCat.getPurchases.mockRejectedValue(new BadGatewayException('down'));

      await expect(
        service.handle(evt('TRANSFER', { transferred_from: [], transferred_to: [U1] })),
      ).rejects.toThrow(BadGatewayException);
      expect(db.events.size).toBe(0);
    });
  });

  describe('other event types', () => {
    it.each(['TEST', 'RENEWAL', 'INITIAL_PURCHASE', 'EXPIRATION', 'BILLING_ISSUE', 'SOMETHING_NEW'])(
      '%s is a 200 no-op',
      async (type) => {
        const { db, service } = setup();
        db.addUser(U1);

        const result = await service.handle(evt(type));

        expect(result.status).toBe('ignored');
        expect(db.rows()).toHaveLength(0);
        expect(db.users.get(U1)?.subscriptionTier).toBe('FREE');
        expect(db.events.size).toBe(0);
      },
    );
  });

  describe('payload validation', () => {
    it.each([[null], [{}], [{ event: 'x' }], [{ event: { type: 'TEST' } }], [{ event: { id: 'e1' } }]])(
      'rejects malformed payload %j with 400',
      async (payload) => {
        const { service } = setup();
        await expect(service.handle(payload)).rejects.toThrow(BadRequestException);
      },
    );

    it('accepts unknown extra fields (RevenueCat adds fields over time)', async () => {
      const { db, service } = setup();
      db.addUser(U1);
      const payload = evt('NON_RENEWING_PURCHASE', { brand_new_field: { nested: true } });
      await expect(service.handle(payload)).resolves.toEqual({ status: 'processed' });
    });
  });
});
