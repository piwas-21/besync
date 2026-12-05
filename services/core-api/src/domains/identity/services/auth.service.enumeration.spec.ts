/**
 * Auth Service - forgot-password / resend-verification give the same answer for every
 * address (no account enumeration) and cap mail per address.
 */

import { createAuthHarness, mockUser, AuthHarness } from './auth.service.test-harness';

const RESET_GENERIC = {
  success: true,
  message: 'If the email exists, a password reset link has been sent',
};
const VERIFY_GENERIC = {
  success: true,
  message: 'If the email exists, a verification link has been sent',
};

describe('AuthService enumeration safety', () => {
  let h: AuthHarness;

  beforeEach(() => {
    h = createAuthHarness();
  });

  describe('requestPasswordReset', () => {
    it('answers identically for an unknown and a known address, sending mail only for the known one', async () => {
      h.prisma.user.findUnique.mockResolvedValueOnce(null);
      const unknown = await h.service.requestPasswordReset('nobody@example.com');
      expect(h.email.sendPasswordResetEmail).not.toHaveBeenCalled();

      h.prisma.user.findUnique.mockResolvedValueOnce(mockUser);
      const known = await h.service.requestPasswordReset('test@example.com');

      expect(unknown).toEqual(RESET_GENERIC);
      expect(known).toEqual(RESET_GENERIC);
      expect(h.email.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
      expect(h.email.sendPasswordResetEmail).toHaveBeenCalledWith(
        mockUser.email,
        expect.any(String)
      );
    });

    it('normalises the email', async () => {
      h.prisma.user.findUnique.mockResolvedValue(null);

      await h.service.requestPasswordReset('  Test@Example.COM ');

      expect(h.prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'test@example.com' },
      });
      expect(h.backoff.consume).toHaveBeenCalledWith('forgot', 'test@example.com', 3, 3600);
    });

    it('silently sends nothing once the per-address cap is hit (same generic answer)', async () => {
      h.backoff.consume.mockResolvedValue(false);

      const result = await h.service.requestPasswordReset('test@example.com');

      expect(result).toEqual(RESET_GENERIC);
      expect(h.prisma.user.findUnique).not.toHaveBeenCalled();
      expect(h.email.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('does not fail the request when the mail cannot be sent', async () => {
      h.prisma.user.findUnique.mockResolvedValue(mockUser);
      h.email.sendPasswordResetEmail.mockRejectedValue(new Error('smtp down'));

      await expect(h.service.requestPasswordReset('test@example.com')).resolves.toEqual(
        RESET_GENERIC
      );
    });

    it('does not fail the request when the mail send throws synchronously', async () => {
      h.prisma.user.findUnique.mockResolvedValue(mockUser);
      h.email.sendPasswordResetEmail.mockImplementation(() => {
        throw new Error('transport not configured');
      });

      await expect(h.service.requestPasswordReset('test@example.com')).resolves.toEqual(
        RESET_GENERIC
      );
      expect(h.email.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
    });
  });

  describe('resendVerificationEmail', () => {
    it('answers identically for unknown, already verified, cooling-down and eligible addresses', async () => {
      // unknown
      h.prisma.user.findUnique.mockResolvedValueOnce(null);
      const unknown = await h.service.resendVerificationEmail('nobody@example.com');

      // already verified (used to be a distinguishable 400)
      h.prisma.user.findUnique.mockResolvedValueOnce({ ...mockUser, emailVerified: true });
      const verified = await h.service.resendVerificationEmail('test@example.com');

      // cooling down (used to be a distinguishable 400)
      h.prisma.user.findUnique.mockResolvedValueOnce(mockUser);
      h.prisma.emailVerificationToken.findFirst.mockResolvedValueOnce({ createdAt: new Date() });
      const cooling = await h.service.resendVerificationEmail('test@example.com');
      expect(h.email.sendVerificationEmail).not.toHaveBeenCalled();

      // eligible
      h.prisma.user.findUnique.mockResolvedValueOnce(mockUser);
      h.prisma.emailVerificationToken.findFirst.mockResolvedValueOnce(null);
      const eligible = await h.service.resendVerificationEmail('test@example.com');

      for (const result of [unknown, verified, cooling, eligible]) {
        expect(result).toEqual(VERIFY_GENERIC);
      }
      expect(h.email.sendVerificationEmail).toHaveBeenCalledTimes(1);
    });

    it('silently sends nothing once the per-address cap is hit', async () => {
      h.backoff.consume.mockResolvedValue(false);

      const result = await h.service.resendVerificationEmail('test@example.com');

      expect(result).toEqual(VERIFY_GENERIC);
      expect(h.prisma.user.findUnique).not.toHaveBeenCalled();
    });
  });
});
