/**
 * Auth Service - sessions: refresh rotation, reuse detection, logout, logout-all,
 * password reset revocation, tokenVersion checks.
 */

import * as crypto from 'crypto';
import { UnauthorizedException } from '@nestjs/common';
import { createAuthHarness, mockUser, AuthHarness } from './auth.service.test-harness';

const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');
const FAMILY = '11111111-1111-4111-8111-111111111111';
const RAW = 'raw-refresh-token-value-0123456789';

const storedToken = (overrides: Record<string, unknown> = {}) => ({
  id: 'rt-1',
  userId: mockUser.id,
  tokenHash: sha256(RAW),
  familyId: FAMILY,
  expiresAt: new Date(Date.now() + 60_000),
  familyExpiresAt: new Date(Date.now() + 80 * 24 * 3600 * 1000),
  revokedAt: null,
  replacedById: null,
  ...overrides,
});

describe('AuthService sessions', () => {
  let h: AuthHarness;

  beforeEach(() => {
    h = createAuthHarness();
  });

  describe('configuration', () => {
    it('defaults to a 15 minute access token and a 30 day refresh token', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockResolvedValue(mockUser);

      const result = await h.service.register({ email: 'a@b.co', password: 'SecureP@ss123' });

      expect(result.expiresIn).toBe(15 * 60);
      const stored = h.prisma.refreshToken.create.mock.calls[0]![0].data;
      const lifetime = stored.expiresAt.getTime() - Date.now();
      expect(lifetime).toBeGreaterThan(29.9 * 24 * 3600 * 1000);
      expect(lifetime).toBeLessThanOrEqual(30 * 24 * 3600 * 1000);
    });

    it('honours JWT_ACCESS_TTL and JWT_REFRESH_TTL', async () => {
      const custom = createAuthHarness({ JWT_ACCESS_TTL: '5m', JWT_REFRESH_TTL: '7d' });
      custom.prisma.user.findUnique.mockResolvedValue(null);
      custom.prisma.user.create.mockResolvedValue(mockUser);

      const result = await custom.service.register({ email: 'a@b.co', password: 'SecureP@ss123' });

      expect(result.expiresIn).toBe(300);
      const stored = custom.prisma.refreshToken.create.mock.calls[0]![0].data;
      expect(stored.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(7 * 24 * 3600 * 1000);
    });

    it('fails at boot on an invalid TTL', () => {
      expect(() => createAuthHarness({ JWT_ACCESS_TTL: 'soon' })).toThrow(/Invalid duration/);
    });
  });

  describe('refresh token storage', () => {
    it('stores only the SHA-256 of a 32-byte random token, never the raw value', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockResolvedValue(mockUser);

      const result = await h.service.register({ email: 'a@b.co', password: 'SecureP@ss123' });

      const data = h.prisma.refreshToken.create.mock.calls[0]![0].data;
      expect(data.tokenHash).toBe(sha256(result.refreshToken));
      expect(JSON.stringify(data)).not.toContain(result.refreshToken);
      expect(Buffer.from(result.refreshToken, 'base64url')).toHaveLength(32);
      expect(data.userId).toBe(mockUser.id);
      expect(data.familyId).toEqual(expect.any(String));
    });

    it('binds the access token to the refresh-token family through sid', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockResolvedValue(mockUser);

      await h.service.register({ email: 'a@b.co', password: 'SecureP@ss123' });

      const family = h.prisma.refreshToken.create.mock.calls[0]![0].data.familyId;
      expect(h.jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ sid: family }));
    });
  });

  describe('refreshSession', () => {
    beforeEach(() => {
      h.prisma.refreshToken.findUnique.mockResolvedValue(storedToken());
      h.prisma.user.findUnique.mockResolvedValue({ ...mockUser, tokenVersion: 3 });
      // the user row as seen under the lock inside the rotation transaction
      h.prisma.$queryRaw.mockResolvedValue([{ token_version: 3, account_status: 'ACTIVE' }]);
    });

    it('rotates: revokes the presented token and issues a new pair in the same family', async () => {
      const result = await h.service.refreshSession(RAW);

      expect(h.prisma.refreshToken.findUnique).toHaveBeenCalledWith({ where: { tokenHash: sha256(RAW) } });
      const claim = h.prisma.refreshToken.updateMany.mock.calls[0]![0];
      expect(claim.where).toEqual({ id: 'rt-1', revokedAt: null });
      expect(claim.data.revokedAt).toBeInstanceOf(Date);

      const created = h.prisma.refreshToken.create.mock.calls[0]![0].data;
      expect(created.familyId).toBe(FAMILY);
      expect(created.id).toBe(claim.data.replacedById);
      expect(result.refreshToken).not.toBe(RAW);
      expect(created.tokenHash).toBe(sha256(result.refreshToken));
      expect(result.token).toBe('mock-jwt-token');
      expect(h.jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ sub: mockUser.id, tv: 3, sid: FAMILY }));
    });

    it('rejects an unknown token', async () => {
      h.prisma.refreshToken.findUnique.mockResolvedValue(null);

      await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);
      expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('rejects an expired token without revoking the family', async () => {
      h.prisma.refreshToken.findUnique.mockResolvedValue(storedToken({ expiresAt: new Date(Date.now() - 1000) }));

      await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);
      expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('revokes the whole family when an already-revoked token is presented (reuse)', async () => {
      h.prisma.refreshToken.findUnique.mockResolvedValue(storedToken({ revokedAt: new Date() }));

      await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);

      expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { familyId: FAMILY, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('treats a lost race (another request already revoked it) as reuse and revokes the family', async () => {
      h.prisma.refreshToken.updateMany
        .mockResolvedValueOnce({ count: 0 }) // atomic claim lost
        .mockResolvedValueOnce({ count: 2 }); // family revoke

      await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);

      expect(h.prisma.refreshToken.updateMany).toHaveBeenLastCalledWith({
        where: { familyId: FAMILY, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it.each(['SUSPENDED', 'BANNED', 'DELETED'] as const)(
      'refuses and ends the family for a %s account',
      async (accountStatus) => {
        h.prisma.user.findUnique.mockResolvedValue({ ...mockUser, accountStatus });

        await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);

        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
        expect(h.prisma.refreshToken.updateMany).toHaveBeenLastCalledWith({
          where: { familyId: FAMILY, revokedAt: null },
          data: { revokedAt: expect.any(Date) },
        });
      },
    );

    it('rejects when the user no longer exists', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);

      await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);
    });

    describe('rotation grace (lost response / client retry)', () => {
      const rotatedAgo = (ms: number) =>
        storedToken({ revokedAt: new Date(Date.now() - ms), replacedById: 'rt-2' });

      it('issues a fresh pair in the SAME family when the just-rotated token is presented again within 30 s', async () => {
        h.prisma.refreshToken.findUnique.mockResolvedValue(rotatedAgo(5_000));

        const result = await h.service.refreshSession(RAW);

        expect(result.refreshToken).toEqual(expect.any(String));
        expect(result.token).toBe('mock-jwt-token');
        expect(h.jwt.sign).toHaveBeenCalledWith(expect.objectContaining({ sid: FAMILY, tv: 3 }));
        const created = h.prisma.refreshToken.create.mock.calls[0]![0].data;
        expect(created.familyId).toBe(FAMILY);
        // nothing is revoked: the family stays alive
        expect(h.prisma.refreshToken.updateMany).not.toHaveBeenCalled();
      });

      it('revokes the family once the grace window has passed', async () => {
        h.prisma.refreshToken.findUnique.mockResolvedValue(rotatedAgo(31_000));

        await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);

        expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledWith({
          where: { familyId: FAMILY, revokedAt: null },
          data: { revokedAt: expect.any(Date) },
        });
        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
      });

      it('gives no grace to a token revoked by logout / reuse detection (no successor)', async () => {
        h.prisma.refreshToken.findUnique.mockResolvedValue(
          storedToken({ revokedAt: new Date(Date.now() - 1_000), replacedById: null }),
        );

        await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);
        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
      });

      it('gives no grace when the family was ended on purpose meanwhile (logout-all)', async () => {
        h.prisma.refreshToken.findUnique.mockResolvedValue(rotatedAgo(2_000));
        h.prisma.refreshToken.findFirst.mockResolvedValue({ id: 'killed-row' });

        await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);

        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
        expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledWith({
          where: { familyId: FAMILY, revokedAt: null },
          data: { revokedAt: expect.any(Date) },
        });
      });

      it('treats two concurrent requests with the same token as a retry, not theft', async () => {
        // first read: still active; the claim is lost; second read: rotated a moment ago
        h.prisma.refreshToken.findUnique
          .mockResolvedValueOnce(storedToken())
          .mockResolvedValueOnce(rotatedAgo(50));
        h.prisma.refreshToken.updateMany.mockResolvedValueOnce({ count: 0 });

        const result = await h.service.refreshSession(RAW);

        expect(result.refreshToken).toEqual(expect.any(String));
        expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledTimes(1); // no family revoke
      });
    });

    describe('absolute family lifetime', () => {
      it('refuses a token whose family has reached its absolute end, however fresh the token', async () => {
        h.prisma.refreshToken.findUnique.mockResolvedValue(
          storedToken({ familyExpiresAt: new Date(Date.now() - 1_000) }),
        );

        await expect(h.service.refreshSession(RAW)).rejects.toThrow(/expired/);
        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
      });

      it('copies familyExpiresAt on rotation and never lets a token outlive its family', async () => {
        const familyEnd = new Date(Date.now() + 2 * 24 * 3600 * 1000); // 2 days left, token TTL is 30 d
        h.prisma.refreshToken.findUnique.mockResolvedValue(storedToken({ familyExpiresAt: familyEnd }));

        await h.service.refreshSession(RAW);

        const created = h.prisma.refreshToken.create.mock.calls[0]![0].data;
        expect(created.familyExpiresAt).toEqual(familyEnd);
        expect(created.expiresAt.getTime()).toBeLessThanOrEqual(familyEnd.getTime());
      });

      it('gives a new family 90 days from login (JWT_REFRESH_MAX_TTL)', async () => {
        h.prisma.user.findUnique.mockResolvedValue(null);
        h.prisma.user.create.mockResolvedValue(mockUser);

        await h.service.register({ email: 'a@b.co', password: 'SecureP@ss123' });

        const data = h.prisma.refreshToken.create.mock.calls[0]![0].data;
        const days = (data.familyExpiresAt.getTime() - Date.now()) / (24 * 3600 * 1000);
        expect(days).toBeGreaterThan(89.9);
        expect(days).toBeLessThanOrEqual(90);
      });
    });

    describe('race with revokeAllSessions / password reset', () => {
      it('runs in a transaction that locks the user row before claiming the token', async () => {
        await h.service.refreshSession(RAW);

        const lockOrder = h.prisma.$queryRaw.mock.invocationCallOrder[0]!;
        const claimOrder = h.prisma.refreshToken.updateMany.mock.invocationCallOrder[0]!;
        expect(typeof h.prisma.$transaction.mock.calls[0]![0]).toBe('function');
        expect(lockOrder).toBeLessThan(claimOrder);
        expect(String(h.prisma.$queryRaw.mock.calls[0]![0].join(''))).toMatch(/FOR UPDATE/);
      });

      it('refuses and revokes the family when tokenVersion changed under the lock', async () => {
        // revokeAllSessions committed between our read (tv 3) and the lock (tv 4)
        h.prisma.$queryRaw.mockResolvedValue([{ token_version: 4, account_status: 'ACTIVE' }]);

        await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);

        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
        expect(h.prisma.refreshToken.updateMany).not.toHaveBeenCalledWith(
          expect.objectContaining({ data: expect.objectContaining({ replacedById: expect.anything() }) }),
        );
        expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledWith({
          where: { familyId: FAMILY, revokedAt: null },
          data: { revokedAt: expect.any(Date) },
        });
      });

      it('refuses when the account was suspended under the lock', async () => {
        h.prisma.$queryRaw.mockResolvedValue([{ token_version: 3, account_status: 'SUSPENDED' }]);

        await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);
        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
      });

      it('refuses when the token was revoked before the claim (revokeAllSessions got there first)', async () => {
        h.prisma.refreshToken.updateMany.mockResolvedValueOnce({ count: 0 });

        await expect(h.service.refreshSession(RAW)).rejects.toThrow(UnauthorizedException);
        expect(h.prisma.refreshToken.create).not.toHaveBeenCalled();
      });
    });
  });

  describe('logout', () => {
    it('revokes the session family, blacklists the access token jti for its lifetime and closes that session sockets', async () => {
      const result = await h.service.logout(mockUser.id, { jti: 'jti-1', sessionId: FAMILY });

      expect(result).toEqual({ success: true, message: 'Logged out successfully' });
      expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { familyId: FAMILY, userId: mockUser.id, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(h.blacklist.blacklistToken).toHaveBeenCalledWith('jti-1', 900);
      expect(h.sessionEvents.emitSessionRevoked).toHaveBeenCalledWith({
        userId: mockUser.id,
        sessionId: FAMILY,
      });
    });

    it('also revokes the family of a refresh token sent in the body', async () => {
      h.prisma.refreshToken.findUnique.mockResolvedValue(storedToken({ familyId: 'other-family' }));

      await h.service.logout(mockUser.id, { refreshToken: RAW });

      expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { familyId: 'other-family', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });

    it("does not revoke somebody else's refresh token", async () => {
      h.prisma.refreshToken.findUnique.mockResolvedValue(storedToken({ userId: 'someone-else' }));

      await h.service.logout(mockUser.id, { refreshToken: RAW });

      expect(h.prisma.refreshToken.updateMany).not.toHaveBeenCalled();
    });

    it('succeeds without any session info and closes no sockets', async () => {
      const result = await h.service.logout(mockUser.id);

      expect(result.success).toBe(true);
      expect(h.blacklist.blacklistToken).not.toHaveBeenCalled();
      expect(h.sessionEvents.emitSessionRevoked).not.toHaveBeenCalled();
    });
  });

  describe('logoutAll / revokeAllSessions', () => {
    it('bumps tokenVersion and revokes every refresh token in one transaction, then closes all sockets', async () => {
      const result = await h.service.logoutAll(mockUser.id);

      expect(result.success).toBe(true);
      expect(h.prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(h.prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { tokenVersion: { increment: 1 } },
      });
      expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: mockUser.id, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      // no sessionId = every socket of the user
      expect(h.sessionEvents.emitSessionRevoked).toHaveBeenCalledWith({ userId: mockUser.id });
    });

    it('revokeAllSessions is usable by account deletion', async () => {
      await h.service.revokeAllSessions(mockUser.id);

      expect(h.prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { tokenVersion: { increment: 1 } },
      });
    });
  });

  describe('resetPassword', () => {
    const token = 'a'.repeat(64);

    it('changes the password, bumps tokenVersion, revokes refresh tokens and consumes the reset token atomically', async () => {
      h.prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'prt-1',
        userId: mockUser.id,
        expiresAt: new Date(Date.now() + 60_000),
      });

      await h.service.resetPassword(token, 'NewSecureP@ss1');

      expect(h.prisma.$transaction).toHaveBeenCalledTimes(1);
      const updateArgs = h.prisma.user.update.mock.calls[0]![0];
      expect(updateArgs.where).toEqual({ id: mockUser.id });
      expect(updateArgs.data.passwordHash).toMatch(/^\$2[aby]\$/);
      expect(updateArgs.data.tokenVersion).toEqual({ increment: 1 });
      expect(h.prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: mockUser.id, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(h.prisma.passwordResetToken.delete).toHaveBeenCalledWith({ where: { id: 'prt-1' } });
      expect(h.sessionEvents.emitSessionRevoked).toHaveBeenCalledWith({ userId: mockUser.id });
    });

    it('clears every login lock and counter of the email (all IPs) after a successful reset', async () => {
      h.prisma.passwordResetToken.findUnique.mockResolvedValue({
        id: 'prt-1',
        userId: mockUser.id,
        expiresAt: new Date(Date.now() + 60_000),
      });
      h.prisma.user.update.mockResolvedValue({ ...mockUser, email: 'Test@Example.com' });

      await h.service.resetPassword(token, 'NewSecureP@ss1');

      expect(h.backoff.clearLoginState).toHaveBeenCalledWith('test@example.com');
    });

    it('does not clear anything when the token is invalid', async () => {
      h.prisma.passwordResetToken.findUnique.mockResolvedValue(null);

      await expect(h.service.resetPassword(token, 'NewSecureP@ss1')).rejects.toThrow();

      expect(h.backoff.clearLoginState).not.toHaveBeenCalled();
    });
  });

  describe('isSessionCurrent', () => {
    it('is true for an active user whose tokenVersion matches', async () => {
      h.prisma.user.findUnique.mockResolvedValue({ tokenVersion: 2, accountStatus: 'ACTIVE' });
      await expect(h.service.isSessionCurrent('u1', 2)).resolves.toBe(true);
    });

    it('is false after the version was bumped', async () => {
      h.prisma.user.findUnique.mockResolvedValue({ tokenVersion: 3, accountStatus: 'ACTIVE' });
      await expect(h.service.isSessionCurrent('u1', 2)).resolves.toBe(false);
    });

    it('is false for a legacy token without tv, without hitting the database', async () => {
      await expect(h.service.isSessionCurrent('u1', undefined)).resolves.toBe(false);
      expect(h.prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('is false for an inactive or missing user', async () => {
      h.prisma.user.findUnique.mockResolvedValueOnce({ tokenVersion: 2, accountStatus: 'SUSPENDED' });
      await expect(h.service.isSessionCurrent('u1', 2)).resolves.toBe(false);
      h.prisma.user.findUnique.mockResolvedValueOnce(null);
      await expect(h.service.isSessionCurrent('u1', 2)).resolves.toBe(false);
    });
  });
});
