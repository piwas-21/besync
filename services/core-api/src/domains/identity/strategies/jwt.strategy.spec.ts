/**
 * JwtStrategy - account status enforcement tests
 */

import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';

const config = { getOrThrow: jest.fn().mockReturnValue('test-secret') };
const prisma = { user: { findUnique: jest.fn() } };
const blacklist = { isBlacklisted: jest.fn().mockResolvedValue(false) };

describe('JwtStrategy.validate', () => {
  let strategy: JwtStrategy;

  beforeEach(() => {
    jest.clearAllMocks();
    strategy = new JwtStrategy(config as any, prisma as any, blacklist as any);
  });

  it('returns the user when the account is ACTIVE', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', email: 'a@b.c', accountStatus: 'ACTIVE' });
    await expect(strategy.validate({ sub: 'u1' })).resolves.toMatchObject({ id: 'u1' });
  });

  it.each(['SUSPENDED', 'BANNED', 'DELETED'])(
    'rejects a %s account with 401',
    async (accountStatus) => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', email: 'a@b.c', accountStatus });
      await expect(strategy.validate({ sub: 'u1' })).rejects.toThrow(UnauthorizedException);
    },
  );

  describe('isPremium', () => {
    const DAY = 24 * 60 * 60 * 1000;
    const base = { id: 'u1', email: 'a@b.c', accountStatus: 'ACTIVE' };

    it('is false for a FREE user', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...base, subscriptionTier: 'FREE', subscriptionExpires: null });
      await expect(strategy.validate({ sub: 'u1' })).resolves.toMatchObject({ isPremium: false });
    });

    it('is false for a FREE user even with a stale future expiry', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...base,
        subscriptionTier: 'FREE',
        subscriptionExpires: new Date(Date.now() + DAY),
      });
      await expect(strategy.validate({ sub: 'u1' })).resolves.toMatchObject({ isPremium: false });
    });

    it('is true for a paid tier that has not expired', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...base,
        subscriptionTier: 'MONTHLY',
        subscriptionExpires: new Date(Date.now() + DAY),
      });
      await expect(strategy.validate({ sub: 'u1' })).resolves.toMatchObject({ id: 'u1', isPremium: true });
    });

    it('is false for a paid tier that has expired', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...base,
        subscriptionTier: 'MONTHLY',
        subscriptionExpires: new Date(Date.now() - DAY),
      });
      await expect(strategy.validate({ sub: 'u1' })).resolves.toMatchObject({ isPremium: false });
    });

    it('is false for a paused subscription (tier kept, no expiry)', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...base, subscriptionTier: 'MONTHLY', subscriptionExpires: null });
      await expect(strategy.validate({ sub: 'u1' })).resolves.toMatchObject({ isPremium: false });
    });

    it('does not run an extra query to compute it', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...base, subscriptionTier: 'FREE', subscriptionExpires: null });
      await strategy.validate({ sub: 'u1' });
      expect(prisma.user.findUnique).toHaveBeenCalledTimes(1);
    });
  });

  it('rejects an unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(strategy.validate({ sub: 'u1' })).rejects.toThrow(UnauthorizedException);
  });
});
