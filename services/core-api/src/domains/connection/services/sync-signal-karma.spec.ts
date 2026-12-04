import {
  KARMA_SIGNAL_CEILING,
  MIN_SENDER_ACCOUNT_AGE_DAYS,
  RECEIVER_KARMA_BOOST,
  SENDER_KARMA_BOOST,
} from './sync-signal.constants';
import { applyKarmaBoosts, boostKarma, senderOldEnoughForKarma } from './sync-signal-karma';

const DAY_MS = 24 * 60 * 60 * 1000;

function makePrisma(counts: number[]) {
  const updateMany = jest.fn();
  for (const count of counts) updateMany.mockResolvedValueOnce({ count });
  updateMany.mockResolvedValue({ count: 0 });
  return { prisma: { profile: { updateMany } } as never, updateMany };
}

describe('senderOldEnoughForKarma', () => {
  it('is false for an unknown age', () => {
    expect(senderOldEnoughForKarma(null)).toBe(false);
  });

  it('is false for an account younger than the minimum age', () => {
    const created = new Date(Date.now() - (MIN_SENDER_ACCOUNT_AGE_DAYS - 1) * DAY_MS);
    expect(senderOldEnoughForKarma(created)).toBe(false);
  });

  it('is true once the account reached the minimum age', () => {
    const created = new Date(Date.now() - MIN_SENDER_ACCOUNT_AGE_DAYS * DAY_MS - 1000);
    expect(senderOldEnoughForKarma(created)).toBe(true);
  });
});

describe('boostKarma', () => {
  it('increments when there is room and stops after the first update', async () => {
    const { prisma, updateMany } = makePrisma([1]);
    await boostKarma(prisma, 'u1', 0.5);
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', karmaScore: { lte: 6.5 } },
      data: { karmaScore: { increment: 0.5 } },
    });
  });

  it('clamps to the ceiling when the increment would overshoot', async () => {
    const { prisma, updateMany } = makePrisma([0, 1]);
    await boostKarma(prisma, 'u1', 0.5);
    expect(updateMany).toHaveBeenLastCalledWith({
      where: { userId: 'u1', karmaScore: { gt: 6.5, lt: KARMA_SIGNAL_CEILING } },
      data: { karmaScore: KARMA_SIGNAL_CEILING },
    });
  });
});

describe('applyKarmaBoosts', () => {
  it('boosts both users and logs the receiver reward when eligible', async () => {
    const { prisma, updateMany } = makePrisma([1, 1]);
    const logger = { log: jest.fn() };
    await applyKarmaBoosts(prisma, logger, 's', 'r', true);
    expect(updateMany.mock.calls.map((c) => c[0].where.userId)).toEqual(['s', 'r']);
    expect(logger.log).toHaveBeenCalledWith(
      `Karma applied: sender +${SENDER_KARMA_BOOST}, receiver +${RECEIVER_KARMA_BOOST}`
    );
  });

  it('skips the receiver and logs the cap when not eligible', async () => {
    const { prisma, updateMany } = makePrisma([1]);
    const logger = { log: jest.fn() };
    await applyKarmaBoosts(prisma, logger, 's', 'r', false);
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(logger.log).toHaveBeenCalledWith(
      `Karma applied: sender +${SENDER_KARMA_BOOST}, receiver capped (daily limit)`
    );
  });
});
