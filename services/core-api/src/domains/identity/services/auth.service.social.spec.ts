/**
 * Auth Service - social sign-in: link by provider sub, never by an unverified email.
 */

import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { SocialProvider } from '../dto/social-login.dto';
import { createAuthHarness, mockUser, AuthHarness } from './auth.service.test-harness';

// Real bcrypt at a capped work factor: cost-12 hashing made auth specs time out under load (T-077).
jest.mock('bcrypt', () => jest.requireActual('../testing/fast-bcrypt').fastBcrypt());

const google = (overrides: Record<string, unknown> = {}) => ({
  provider: SocialProvider.GOOGLE,
  sub: 'google-sub-1',
  email: 'person@example.com',
  emailVerified: true,
  ...overrides,
});

const apple = (overrides: Record<string, unknown> = {}) => ({
  provider: SocialProvider.APPLE,
  sub: 'apple-sub-1',
  email: 'person@example.com',
  emailVerified: true,
  ...overrides,
});

const dto = { provider: SocialProvider.GOOGLE, idToken: 'id-token' };

describe('AuthService social login', () => {
  let h: AuthHarness;

  beforeEach(() => {
    h = createAuthHarness();
  });

  describe('known provider sub', () => {
    it('signs in the linked account without touching emailVerified or creating a user', async () => {
      h.socialVerifier.verify.mockResolvedValue(google());
      const linked = { ...mockUser, googleSub: 'google-sub-1', emailVerified: false };
      h.prisma.user.findUnique.mockResolvedValueOnce(linked);

      const result = await h.service.socialLogin(dto);

      expect(h.prisma.user.findUnique).toHaveBeenCalledWith({
        where: { googleSub: 'google-sub-1' },
      });
      expect(h.prisma.user.create).not.toHaveBeenCalled();
      expect(h.prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { lastLoginAt: expect.any(Date) },
      });
      expect(result.isNewUser).toBe(false);
      expect(result.refreshToken).toEqual(expect.any(String));
      expect(result.user).not.toHaveProperty('googleSub');
    });

    it('uses the appleSub column for Apple', async () => {
      h.socialVerifier.verify.mockResolvedValue(apple({ email: undefined }));
      h.prisma.user.findUnique.mockResolvedValueOnce({ ...mockUser, appleSub: 'apple-sub-1' });

      await h.service.socialLogin({ provider: SocialProvider.APPLE, idToken: 't' });

      expect(h.prisma.user.findUnique).toHaveBeenCalledWith({ where: { appleSub: 'apple-sub-1' } });
    });

    it.each(['SUSPENDED', 'BANNED', 'DELETED'] as const)(
      'refuses a %s account',
      async (accountStatus) => {
        h.socialVerifier.verify.mockResolvedValue(google());
        h.prisma.user.findUnique.mockResolvedValueOnce({
          ...mockUser,
          googleSub: 'google-sub-1',
          accountStatus,
        });

        await expect(h.service.socialLogin(dto)).rejects.toThrow(ForbiddenException);
      }
    );
  });

  describe('unknown sub, email belongs to an existing account', () => {
    it('links the sub when BOTH the provider email and the account email are verified', async () => {
      h.socialVerifier.verify.mockResolvedValue(google());
      h.prisma.user.findUnique
        .mockResolvedValueOnce(null) // by sub
        .mockResolvedValueOnce({ ...mockUser, email: 'person@example.com', emailVerified: true });
      h.prisma.user.update.mockResolvedValue({
        ...mockUser,
        emailVerified: true,
        googleSub: 'google-sub-1',
      });

      const result = await h.service.socialLogin(dto);

      expect(h.prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { googleSub: 'google-sub-1', lastLoginAt: expect.any(Date) },
      });
      expect(result.isNewUser).toBe(false);
    });

    it('REFUSES to merge into an account whose email is not verified (account takeover)', async () => {
      h.socialVerifier.verify.mockResolvedValue(google());
      h.prisma.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...mockUser, email: 'person@example.com', emailVerified: false });

      const error = await h.service.socialLogin(dto).catch((e) => e);

      expect(error).toBeInstanceOf(ConflictException);
      expect(error.message).toMatch(/sign in with your email and password/i);
      expect(h.prisma.user.update).not.toHaveBeenCalled();
      expect(h.prisma.user.create).not.toHaveBeenCalled();
      expect(h.jwt.sign).not.toHaveBeenCalled();
    });

    it('REFUSES to merge when the provider does not vouch for the email', async () => {
      h.socialVerifier.verify.mockResolvedValue(apple({ emailVerified: false }));
      h.prisma.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...mockUser, emailVerified: true });

      await expect(
        h.service.socialLogin({ provider: SocialProvider.APPLE, idToken: 't' })
      ).rejects.toThrow(ConflictException);
      expect(h.prisma.user.update).not.toHaveBeenCalled();
    });

    it('refuses when the account is already linked to a DIFFERENT identity of the same provider', async () => {
      h.socialVerifier.verify.mockResolvedValue(google());
      h.prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
        ...mockUser,
        emailVerified: true,
        googleSub: 'someone-elses-sub',
      });

      await expect(h.service.socialLogin(dto)).rejects.toThrow(ConflictException);
      expect(h.prisma.user.update).not.toHaveBeenCalled();
    });

    it('never sets emailVerified on an existing account', async () => {
      h.socialVerifier.verify.mockResolvedValue(google());
      h.prisma.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...mockUser, emailVerified: true });
      h.prisma.user.update.mockResolvedValue(mockUser);

      await h.service.socialLogin(dto);

      for (const [args] of h.prisma.user.update.mock.calls) {
        expect(args.data).not.toHaveProperty('emailVerified');
      }
    });

    it('refuses a suspended account before linking', async () => {
      h.socialVerifier.verify.mockResolvedValue(google());
      h.prisma.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...mockUser, emailVerified: true, accountStatus: 'SUSPENDED' });

      await expect(h.service.socialLogin(dto)).rejects.toThrow(ForbiddenException);
      expect(h.prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('new account', () => {
    it('creates it with the sub and emailVerified=true only because the provider vouched', async () => {
      h.socialVerifier.verify.mockResolvedValue(google({ email: 'Person@Example.com' }));
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockResolvedValue({
        ...mockUser,
        googleSub: 'google-sub-1',
        emailVerified: true,
      });

      const result = await h.service.socialLogin(dto);

      const data = h.prisma.user.create.mock.calls[0]![0].data;
      expect(data.email).toBe('person@example.com');
      expect(data.googleSub).toBe('google-sub-1');
      expect(data.emailVerified).toBe(true);
      expect(data.passwordHash).toMatch(/^\$2[aby]\$/);
      expect(data.hasPassword).toBe(false); // social-only: deletion re-auth needs the provider token
      expect(result.isNewUser).toBe(true);
    });

    it('creates it with emailVerified=false when the provider did not vouch', async () => {
      h.socialVerifier.verify.mockResolvedValue(apple({ emailVerified: false }));
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockResolvedValue(mockUser);

      await h.service.socialLogin({ provider: SocialProvider.APPLE, idToken: 't' });

      const data = h.prisma.user.create.mock.calls[0]![0].data;
      expect(data.emailVerified).toBe(false);
      expect(data.appleSub).toBe('apple-sub-1');
    });

    it('needs an email for a first sign-in', async () => {
      h.socialVerifier.verify.mockResolvedValue(apple({ email: undefined, emailVerified: false }));
      h.prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        h.service.socialLogin({ provider: SocialProvider.APPLE, idToken: 't' })
      ).rejects.toThrow(BadRequestException);
    });

    it('turns a unique-constraint race into a conflict, not a 500', async () => {
      h.socialVerifier.verify.mockResolvedValue(google());
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockRejectedValue({ code: 'P2002' });

      await expect(h.service.socialLogin(dto)).rejects.toThrow(ConflictException);
    });

    it('does not log the email address', async () => {
      const logSpy = jest.spyOn((h.service as any).logger, 'log');
      h.socialVerifier.verify.mockResolvedValue(google());
      h.prisma.user.findUnique.mockResolvedValue(null);
      h.prisma.user.create.mockResolvedValue(mockUser);

      await h.service.socialLogin(dto);

      for (const [message] of logSpy.mock.calls) {
        expect(String(message)).not.toContain('person@example.com');
        expect(String(message)).not.toContain('@');
      }
    });
  });

  describe('linkSocial (explicit link while signed in)', () => {
    it('stores the sub on the signed-in user', async () => {
      h.socialVerifier.verify.mockResolvedValue(google());
      h.prisma.user.findUnique
        .mockResolvedValueOnce(null) // by sub
        .mockResolvedValueOnce(mockUser); // by id

      const result = await h.service.linkSocial(mockUser.id, dto);

      expect(h.prisma.user.update).toHaveBeenCalledWith({
        where: { id: mockUser.id },
        data: { googleSub: 'google-sub-1' },
      });
      expect(result).toEqual({ success: true, provider: SocialProvider.GOOGLE });
    });

    it('refuses an identity that belongs to another account', async () => {
      h.socialVerifier.verify.mockResolvedValue(google());
      h.prisma.user.findUnique.mockResolvedValueOnce({ ...mockUser, id: 'another-user' });

      await expect(h.service.linkSocial(mockUser.id, dto)).rejects.toThrow(ConflictException);
      expect(h.prisma.user.update).not.toHaveBeenCalled();
    });

    it('refuses to replace a different identity of the same provider', async () => {
      h.socialVerifier.verify.mockResolvedValue(google());
      h.prisma.user.findUnique
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ ...mockUser, googleSub: 'other-sub' });

      await expect(h.service.linkSocial(mockUser.id, dto)).rejects.toThrow(ConflictException);
    });
  });
});
