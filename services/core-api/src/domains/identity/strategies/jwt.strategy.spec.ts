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

  it('rejects an unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(strategy.validate({ sub: 'u1' })).rejects.toThrow(UnauthorizedException);
  });
});
