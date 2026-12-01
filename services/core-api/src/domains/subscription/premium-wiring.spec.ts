/**
 * Premium wiring: the user that JwtStrategy puts on the request (req.user.isPremium) reaches
 * the sync-signal and discovery services as the isPremium argument, for FREE / active /
 * expired subscriptions. The limits themselves (1 vs 5 signals, 10 vs 25 picks) are
 * covered by the service specs and the SubscriptionService status spec.
 */

import { JwtStrategy } from '../identity/strategies/jwt.strategy';
import { SyncSignalController } from '../connection/controllers/sync-signal.controller';
import { DiscoveryController } from '../connection/controllers/discovery.controller';
import { DAY_MS } from './subscription.utils';

const prisma = { user: { findUnique: jest.fn() } };
const config = { getOrThrow: jest.fn().mockReturnValue('secret') };
const blacklist = { isBlacklisted: jest.fn().mockResolvedValue(false) };

const syncService = {
  sendSignal: jest.fn().mockResolvedValue({}),
  getRemainingSignals: jest.fn().mockResolvedValue(0),
};
const discoveryService = { getDiscoveryFeed: jest.fn().mockResolvedValue({}) };

const yourTurn = { assertBelowCap: jest.fn().mockResolvedValue(undefined) };
const strategy = new JwtStrategy(config as any, prisma as any, blacklist as any);
const syncController = new SyncSignalController(syncService as any, yourTurn as never);
const discoveryController = new DiscoveryController(
  discoveryService as any,
  yourTurn as never,
  {} as never,
  {} as never,
  {} as never
);

const scenarios: Array<
  [string, { subscriptionTier: string; subscriptionExpires: Date | null }, boolean]
> = [
  ['FREE', { subscriptionTier: 'FREE', subscriptionExpires: null }, false],
  [
    'active premium',
    { subscriptionTier: 'MONTHLY', subscriptionExpires: new Date(Date.now() + 5 * DAY_MS) },
    true,
  ],
  [
    'expired premium',
    { subscriptionTier: 'MONTHLY', subscriptionExpires: new Date(Date.now() - 5 * DAY_MS) },
    false,
  ],
];

describe.each(scenarios)('%s user', (_label, subscription, expected) => {
  let req: any;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'a@b.c',
      accountStatus: 'ACTIVE',
      tokenVersion: 0,
      ...subscription,
    });
    req = { user: await strategy.validate({ sub: 'u1', tv: 0 }) };
  });

  it(`sets req.user.isPremium = ${expected}`, () => {
    expect(req.user.isPremium).toBe(expected);
  });

  it('sync signal: sendSignal and remaining receive the flag', async () => {
    await syncController.sendSignal(req, {
      toUserId: 'u2',
      message: 'a thoughtful message',
    } as any);
    expect(syncService.sendSignal).toHaveBeenCalledWith(
      'u1',
      'u2',
      'a thoughtful message',
      expected,
      undefined
    );

    const remaining = await syncController.getRemainingSignals(req);
    expect(syncService.getRemainingSignals).toHaveBeenCalledWith('u1', expected);
    expect(remaining).toMatchObject({ isPremium: expected, dailyLimit: expected ? 5 : 1 });
  });

  it('discovery: feed receives the flag', async () => {
    await discoveryController.getFeed(req);
    expect(discoveryService.getDiscoveryFeed).toHaveBeenCalledWith('u1', expected, undefined);
  });
});
