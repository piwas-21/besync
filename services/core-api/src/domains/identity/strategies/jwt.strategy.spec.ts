/**
 * JwtStrategy - account status, tokenVersion and blacklist enforcement tests
 */

import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';

const config = { getOrThrow: jest.fn().mockReturnValue('test-secret') };
const prisma = { user: { findUnique: jest.fn() } };
const blacklist = {
  isBlacklisted: jest.fn().mockResolvedValue(false),
  isFamilyRevoked: jest.fn().mockResolvedValue(false),
};

describe('JwtStrategy.validate', () => {
  let strategy: JwtStrategy;

  beforeEach(() => {
    jest.clearAllMocks();
    blacklist.isBlacklisted.mockResolvedValue(false);
    blacklist.isFamilyRevoked.mockResolvedValue(false);
    strategy = new JwtStrategy(config as any, prisma as any, blacklist as any);
  });

  it('returns the user when the account is ACTIVE', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'a@b.c',
      accountStatus: 'ACTIVE',
      tokenVersion: 0,
    });
    await expect(strategy.validate({ sub: 'u1', tv: 0 })).resolves.toMatchObject({ id: 'u1' });
  });

  it('exposes the jti and the session id to the controllers (logout needs both)', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'a@b.c',
      accountStatus: 'ACTIVE',
      tokenVersion: 0,
    });
    await expect(
      strategy.validate({ sub: 'u1', tv: 0, jti: 'j1', sid: 's1' })
    ).resolves.toMatchObject({
      jti: 'j1',
      sid: 's1',
    });
  });

  it.each(['SUSPENDED', 'BANNED', 'DELETED'])(
    'rejects a %s account with 401',
    async (accountStatus) => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'a@b.c',
        accountStatus,
        tokenVersion: 0,
      });
      await expect(strategy.validate({ sub: 'u1', tv: 0 })).rejects.toThrow(UnauthorizedException);
    }
  );

  describe('tokenVersion', () => {
    const active = { id: 'u1', email: 'a@b.c', accountStatus: 'ACTIVE' };

    it('rejects a token issued before the last logout-everywhere / password reset', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...active, tokenVersion: 3 });
      await expect(strategy.validate({ sub: 'u1', tv: 2 })).rejects.toThrow(UnauthorizedException);
    });

    it('rejects a legacy token without a tv claim', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...active, tokenVersion: 0 });
      await expect(strategy.validate({ sub: 'u1' })).rejects.toThrow(UnauthorizedException);
    });

    it('accepts a token whose tv matches', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...active, tokenVersion: 3 });
      await expect(strategy.validate({ sub: 'u1', tv: 3 })).resolves.toMatchObject({ id: 'u1' });
    });

    it('still enforces tokenVersion from the database when the jti blacklist cannot answer (Redis down)', async () => {
      // the blacklist service logs and answers false when Redis is unavailable
      blacklist.isBlacklisted.mockResolvedValue(false);
      prisma.user.findUnique.mockResolvedValue({ ...active, tokenVersion: 5 });

      await expect(strategy.validate({ sub: 'u1', tv: 4, jti: 'j1' })).rejects.toThrow(
        UnauthorizedException
      );
      expect(prisma.user.findUnique).toHaveBeenCalled();
    });
  });

  describe('revoked refresh-token family (reuse detection)', () => {
    const active = { id: 'u1', email: 'a@b.c', accountStatus: 'ACTIVE', tokenVersion: 0 };

    it('rejects an access token whose fid is in the revoked-family set', async () => {
      blacklist.isFamilyRevoked.mockResolvedValue(true);
      prisma.user.findUnique.mockResolvedValue(active);

      await expect(
        strategy.validate({ sub: 'u1', tv: 0, jti: 'j1', fid: 'fam-1' })
      ).rejects.toThrow(UnauthorizedException);
      expect(blacklist.isFamilyRevoked).toHaveBeenCalledWith('fam-1');
    });

    it('accepts a token of a family that is not revoked', async () => {
      blacklist.isFamilyRevoked.mockResolvedValue(false);
      prisma.user.findUnique.mockResolvedValue(active);

      await expect(
        strategy.validate({ sub: 'u1', tv: 0, jti: 'j1', fid: 'fam-2' })
      ).resolves.toMatchObject({
        id: 'u1',
      });
    });

    it('skips the check for a token without fid', async () => {
      prisma.user.findUnique.mockResolvedValue(active);

      await strategy.validate({ sub: 'u1', tv: 0 });

      expect(blacklist.isFamilyRevoked).not.toHaveBeenCalled();
    });
  });

  it('rejects a blacklisted jti before touching the database', async () => {
    blacklist.isBlacklisted.mockResolvedValue(true);

    await expect(strategy.validate({ sub: 'u1', tv: 0, jti: 'j1' })).rejects.toThrow(
      UnauthorizedException
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  describe('isPremium', () => {
    const DAY = 24 * 60 * 60 * 1000;
    const base = { id: 'u1', email: 'a@b.c', accountStatus: 'ACTIVE', tokenVersion: 0 };
    const validate = () => strategy.validate({ sub: 'u1', tv: 0 });

    it('is false for a FREE user', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...base,
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
      await expect(validate()).resolves.toMatchObject({ isPremium: false });
    });

    it('is false for a FREE user even with a stale future expiry', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...base,
        subscriptionTier: 'FREE',
        subscriptionExpires: new Date(Date.now() + DAY),
      });
      await expect(validate()).resolves.toMatchObject({ isPremium: false });
    });

    it('is true for a paid tier that has not expired', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...base,
        subscriptionTier: 'MONTHLY',
        subscriptionExpires: new Date(Date.now() + DAY),
      });
      await expect(validate()).resolves.toMatchObject({ id: 'u1', isPremium: true });
    });

    it('is false for a paid tier that has expired', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...base,
        subscriptionTier: 'MONTHLY',
        subscriptionExpires: new Date(Date.now() - DAY),
      });
      await expect(validate()).resolves.toMatchObject({ isPremium: false });
    });

    it('is false for a paused subscription (tier kept, no expiry)', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...base,
        subscriptionTier: 'MONTHLY',
        subscriptionExpires: null,
      });
      await expect(validate()).resolves.toMatchObject({ isPremium: false });
    });

    it('does not run an extra query to compute it', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...base,
        subscriptionTier: 'FREE',
        subscriptionExpires: null,
      });
      await validate();
      expect(prisma.user.findUnique).toHaveBeenCalledTimes(1);
    });
  });

  it('rejects an unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(strategy.validate({ sub: 'u1', tv: 0 })).rejects.toThrow(UnauthorizedException);
  });
});
