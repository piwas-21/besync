/**
 * SubscriptionService - status shape (incl. paused), sync and pause/resume wiring.
 */

import {
  BadGatewayException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import { EntitlementService, PurchaseOwnerChangedError } from './entitlement.service';
import { FakePrisma } from '../testing/fake-prisma';
import { DAY_MS } from '../subscription.utils';
import {
  DEFAULT_DAILY_PICKS,
  PREMIUM_DAILY_PICKS,
} from '../../connection/services/discovery.service';
import {
  FREE_DAILY_LIMIT,
  PREMIUM_DAILY_LIMIT,
} from '../../connection/services/sync-signal.service';

const U1 = 'u1';
const inDays = (days: number) => new Date(Date.now() + days * DAY_MS);

function setup(opts: { configured?: boolean } = {}) {
  const db = new FakePrisma();
  const entitlement = new EntitlementService(db as any, { get: () => undefined } as any);
  const revenueCat = {
    isConfigured: jest.fn().mockReturnValue(opts.configured ?? false),
    getPurchases: jest.fn().mockResolvedValue([]),
  };
  const service = new SubscriptionService(db as any, entitlement, revenueCat as any);
  return { db, service, revenueCat };
}

const addPass = (db: FakePrisma, extra: Record<string, unknown> = {}) =>
  db.addSubscription({
    userId: U1,
    tier: 'MONTHLY',
    startDate: inDays(-20),
    endDate: inDays(10),
    totalDays: 30,
    remainingDays: 30,
    storeTransactionId: `tx-${Math.random()}`,
    store: 'PLAY_STORE',
    productId: 'premium_1m',
    ...extra,
  });

/** Pauses already used by U1 (the per-user pause log). */
const seedPauses = (db: FakePrisma, n: number) => {
  for (let i = 1; i <= n; i += 1) {
    db.events.set(`pause:${U1}:${i}`, {
      id: `pause:${U1}:${i}`,
      type: 'PREMIUM_PAUSE',
      appUserId: U1,
    });
  }
};

describe('SubscriptionService.getStatus (legacy pause counts)', () => {
  it('seeds the pauses used from the legacy per-pass count while the pause log is empty', async () => {
    const { db, service } = setup();
    db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: inDays(10) });
    addPass(db, { freezeCount: 2 });
    addPass(db, { freezeCount: 1, status: 'EXPIRED' });
    await expect(service.getStatus(U1)).resolves.toMatchObject({ freezesLeft: 3 });
  });

  it('the pause log wins once it exists', async () => {
    const { db, service } = setup();
    db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: inDays(10) });
    addPass(db, { freezeCount: 4 });
    seedPauses(db, 1);
    await expect(service.getStatus(U1)).resolves.toMatchObject({ freezesLeft: 4 });
  });
});

describe('SubscriptionService.getStatus', () => {
  it('FREE user: not premium, free limits, full pauses, no store', async () => {
    const { db, service } = setup();
    db.addUser(U1);

    await expect(service.getStatus(U1)).resolves.toEqual({
      isPremium: false,
      tier: 'FREE',
      expiresAt: null,
      store: null,
      isFrozen: false,
      remainingDays: null,
      freezesLeft: 5,
      autoRenew: false,
      limits: { syncSignalsPerDay: FREE_DAILY_LIMIT, dailyPicks: DEFAULT_DAILY_PICKS },
    });
  });

  it('active premium: tier, expiry, store, days left and premium limits', async () => {
    const { db, service } = setup();
    const expires = inDays(10);
    db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: expires });
    addPass(db);
    seedPauses(db, 2);

    const status = await service.getStatus(U1);

    expect(status).toEqual({
      isPremium: true,
      tier: 'MONTHLY',
      expiresAt: expires,
      store: 'PLAY_STORE',
      isFrozen: false,
      remainingDays: 10,
      freezesLeft: 3,
      autoRenew: false,
      limits: { syncSignalsPerDay: PREMIUM_DAILY_LIMIT, dailyPicks: PREMIUM_DAILY_PICKS },
    });
  });

  it('expired premium reads as FREE', async () => {
    const { db, service } = setup();
    db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: inDays(-2) });
    addPass(db, { status: 'EXPIRED', endDate: inDays(-2) });

    const status = await service.getStatus(U1);

    expect(status).toMatchObject({
      isPremium: false,
      tier: 'FREE',
      expiresAt: null,
      store: null,
      remainingDays: null,
    });
    expect(status.limits).toEqual({
      syncSignalsPerDay: FREE_DAILY_LIMIT,
      dailyPicks: DEFAULT_DAILY_PICKS,
    });
  });

  it('paused: isPremium false, isFrozen true, remainingDays = saved days, expiresAt null, premium limits off', async () => {
    const { db, service } = setup();
    db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: null });
    // paused passes are laid out from frozenAt: the window length is the saved time (12 days)
    const frozenAt = inDays(-1);
    addPass(db, {
      isFrozen: true,
      frozenAt,
      startDate: frozenAt,
      endDate: new Date(frozenAt.getTime() + 12 * DAY_MS),
      remainingDays: 12,
      status: 'FROZEN',
    });
    seedPauses(db, 1);

    const status = await service.getStatus(U1);

    expect(status).toEqual({
      isPremium: false,
      tier: 'MONTHLY',
      expiresAt: null,
      store: 'PLAY_STORE',
      isFrozen: true,
      remainingDays: 12,
      freezesLeft: 4,
      autoRenew: false,
      limits: { syncSignalsPerDay: FREE_DAILY_LIMIT, dailyPicks: DEFAULT_DAILY_PICKS },
    });
  });

  it('ignores refunded passes when picking the store', async () => {
    const { db, service } = setup();
    db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: inDays(10) });
    addPass(db, { store: 'APP_STORE', status: 'REFUNDED', endDate: inDays(30) });
    addPass(db, { store: 'PLAY_STORE' });

    expect((await service.getStatus(U1)).store).toBe('PLAY_STORE');
  });
});

describe('SubscriptionService pause / resume return the paused contract shape', () => {
  it('pause -> paused status, resume -> premium again; 409s propagate', async () => {
    const { db, service } = setup();
    db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: inDays(10) });
    addPass(db);

    const paused = await service.pause(U1);
    expect(paused).toMatchObject({
      isPremium: false,
      isFrozen: true,
      remainingDays: 10,
      expiresAt: null,
      freezesLeft: 4,
      limits: { syncSignalsPerDay: FREE_DAILY_LIMIT, dailyPicks: DEFAULT_DAILY_PICKS },
    });
    await expect(service.pause(U1)).rejects.toThrow(ConflictException);

    const resumed = await service.resume(U1);
    expect(resumed).toMatchObject({
      isPremium: true,
      isFrozen: false,
      remainingDays: 10,
      freezesLeft: 4,
    });
    expect(resumed.expiresAt).toBeInstanceOf(Date);
    await expect(service.resume(U1)).rejects.toThrow(ConflictException);
  });
});

describe('SubscriptionService.sync', () => {
  const savedNodeEnv = process.env.NODE_ENV;
  afterEach(() => {
    if (savedNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = savedNodeEnv;
  });

  it.each(['test', 'development'])(
    'without REVENUECAT_SECRET_API_KEY returns the current status in %s and does not call out',
    async (nodeEnv) => {
      process.env.NODE_ENV = nodeEnv;
      const { db, service, revenueCat } = setup({ configured: false });
      db.addUser(U1);

      const status = await service.sync(U1);

      expect(status.isPremium).toBe(false);
      expect(revenueCat.getPurchases).not.toHaveBeenCalled();
    }
  );

  it.each(['production', 'staging', undefined])(
    'without REVENUECAT_SECRET_API_KEY answers 503 in production-like mode (NODE_ENV=%s), no status, no call out',
    async (nodeEnv) => {
      if (nodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = nodeEnv;
      const { db, service, revenueCat } = setup({ configured: false });
      db.addUser(U1);
      const statusSpy = jest.spyOn(service, 'getStatus');

      await expect(service.sync(U1)).rejects.toThrow(ServiceUnavailableException);

      expect(statusSpy).not.toHaveBeenCalled();
      expect(revenueCat.getPurchases).not.toHaveBeenCalled();
    }
  );

  it('with the key set still syncs in production', async () => {
    process.env.NODE_ENV = 'production';
    const { db, service, revenueCat } = setup({ configured: true });
    db.addUser(U1);

    await expect(service.sync(U1)).resolves.toMatchObject({ isPremium: false });
    expect(revenueCat.getPurchases).toHaveBeenCalledWith(U1);
  });

  it('grants purchases RevenueCat knows about and is idempotent', async () => {
    const { db, service, revenueCat } = setup({ configured: true });
    db.addUser(U1);
    revenueCat.getPurchases.mockResolvedValue([
      {
        productId: 'premium_3m',
        transactionId: 'tx-1',
        store: 'APP_STORE',
        environment: 'PRODUCTION',
        purchasedAt: new Date(),
      },
    ]);

    const first = await service.sync(U1);
    const second = await service.sync(U1);

    expect(revenueCat.getPurchases).toHaveBeenCalledWith(U1);
    expect(first).toMatchObject({
      isPremium: true,
      tier: 'QUARTERLY',
      store: 'APP_STORE',
      remainingDays: 90,
    });
    expect(second.remainingDays).toBe(90);
    expect(db.rows(U1)).toHaveLength(1);
  });

  it('treats a unique violation from a racing webhook as a duplicate: retries, then returns the status (no 500)', async () => {
    const dup = Object.assign(new Error('unique'), { code: 'P2002' });
    const { db, service, revenueCat } = setup({ configured: true });
    db.addUser(U1);
    revenueCat.getPurchases.mockResolvedValue([
      {
        productId: 'premium_1m',
        transactionId: 'tx-race',
        store: 'APP_STORE',
        environment: 'PRODUCTION',
        purchasedAt: new Date(),
      },
    ]);
    const entitlement = (service as any).entitlement as EntitlementService;
    const spy = jest.spyOn(entitlement, 'reconcilePurchases').mockRejectedValueOnce(dup);

    // first attempt collides, the retry runs for real and grants
    await expect(service.sync(U1)).resolves.toMatchObject({ isPremium: true });
    expect(spy).toHaveBeenCalledTimes(2);

    // persistent collision still does not surface as an error
    spy.mockReset();
    spy.mockRejectedValue(dup);
    await expect(service.sync(U1)).resolves.toMatchObject({ isPremium: true });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('retries once when a transfer moved a purchase while waiting for the locks', async () => {
    const { db, service, revenueCat } = setup({ configured: true });
    db.addUser(U1);
    revenueCat.getPurchases.mockResolvedValue([
      {
        productId: 'premium_1m',
        transactionId: 'tx-moved',
        store: 'APP_STORE',
        environment: 'PRODUCTION',
        purchasedAt: new Date(),
      },
    ]);
    const spy = jest
      .spyOn((service as any).entitlement as EntitlementService, 'reconcilePurchases')
      .mockRejectedValueOnce(new PurchaseOwnerChangedError());

    await expect(service.sync(U1)).resolves.toMatchObject({ isPremium: true });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('fails with the retryable 409 (not "duplicate") when purchases keep changing owner during the restore', async () => {
    const { db, service, revenueCat } = setup({ configured: true });
    db.addUser(U1);
    revenueCat.getPurchases.mockResolvedValue([
      {
        productId: 'premium_1m',
        transactionId: 'tx-moving',
        store: 'APP_STORE',
        environment: 'PRODUCTION',
        purchasedAt: new Date(),
      },
    ]);
    const spy = jest
      .spyOn((service as any).entitlement as EntitlementService, 'reconcilePurchases')
      .mockRejectedValue(new PurchaseOwnerChangedError());
    const warn = jest.spyOn((service as any).logger, 'warn').mockImplementation(() => undefined);
    const log = jest.spyOn((service as any).logger, 'log').mockImplementation(() => undefined);

    await expect(service.sync(U1)).rejects.toThrow(PurchaseOwnerChangedError);

    expect(spy).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(log).not.toHaveBeenCalledWith(expect.stringContaining('duplicate'));
  });

  it.each([
    ['owner change then duplicate', 'owner', 'dup', true],
    ['duplicate then owner change', 'dup', 'owner', false],
  ])('on two different races (%s) the second error decides', async (_name, one, two, ok) => {
    const errors: Record<string, Error> = {
      dup: Object.assign(new Error('unique'), { code: 'P2002' }),
      owner: new PurchaseOwnerChangedError(),
    };
    const { db, service, revenueCat } = setup({ configured: true });
    db.addUser(U1);
    revenueCat.getPurchases.mockResolvedValue([
      {
        productId: 'premium_1m',
        transactionId: 'tx-two',
        store: 'APP_STORE',
        environment: 'PRODUCTION',
        purchasedAt: new Date(),
      },
    ]);
    const spy = jest
      .spyOn(service['entitlement'], 'reconcilePurchases')
      .mockRejectedValueOnce(errors[one])
      .mockRejectedValueOnce(errors[two]);

    const outcome = await service.sync(U1).then(
      () => true,
      (error: unknown) => !(error instanceof PurchaseOwnerChangedError)
    );

    expect(outcome).toBe(ok);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('a late restore of a stacked pass gives its full days after the existing passes', async () => {
    const { db, service, revenueCat } = setup({ configured: true });
    db.addUser(U1, { subscriptionTier: 'MONTHLY', subscriptionExpires: inDays(10) });
    addPass(db, { storeTransactionId: 'tx-live' }); // 10 days left
    revenueCat.getPurchases.mockResolvedValue([
      {
        productId: 'premium_1m',
        transactionId: 'tx-old',
        store: 'APP_STORE',
        environment: 'PRODUCTION',
        purchasedAt: inDays(-200),
      },
    ]);

    const status = await service.sync(U1);

    expect(status).toMatchObject({ isPremium: true, remainingDays: 40 });
    expect(db.rows(U1)).toHaveLength(2);
  });

  it('other sync errors still propagate', async () => {
    const { db, service, revenueCat } = setup({ configured: true });
    db.addUser(U1);
    revenueCat.getPurchases.mockResolvedValue([
      {
        productId: 'premium_1m',
        transactionId: 'tx-x',
        store: 'APP_STORE',
        environment: 'PRODUCTION',
        purchasedAt: new Date(),
      },
    ]);
    jest
      .spyOn((service as any).entitlement as EntitlementService, 'reconcilePurchases')
      .mockRejectedValue(new Error('boom'));
    await expect(service.sync(U1)).rejects.toThrow('boom');
  });

  it('propagates a RevenueCat failure as 502 without changing anything', async () => {
    const { db, service, revenueCat } = setup({ configured: true });
    db.addUser(U1);
    revenueCat.getPurchases.mockRejectedValue(new BadGatewayException('down'));

    await expect(service.sync(U1)).rejects.toThrow(BadGatewayException);
    expect(db.rows()).toHaveLength(0);
  });
});
