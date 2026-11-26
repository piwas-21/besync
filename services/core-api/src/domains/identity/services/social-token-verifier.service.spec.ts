/**
 * SocialTokenVerifier - email_verified enforcement and sub extraction
 */

import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { SocialProvider } from '../dto/social-login.dto';
import { SocialTokenVerifier } from './social-token-verifier.service';

const mockGoogleVerify = jest.fn();
jest.mock('google-auth-library', () => ({
  OAuth2Client: jest.fn().mockImplementation(() => ({
    verifyIdToken: (...args: unknown[]) => mockGoogleVerify(...args),
  })),
}));

const mockAppleVerify = jest.fn();
jest.mock('apple-signin-auth', () => ({
  verifyIdToken: (...args: unknown[]) => mockAppleVerify(...args),
}));

const config = (values: Record<string, string>) => ({
  get: (key: string, fallback = '') => values[key] ?? fallback,
});

const googlePayload = (overrides: Record<string, unknown> = {}) => ({
  getPayload: () => ({
    sub: 'g-sub',
    email: 'person@example.com',
    email_verified: true,
    name: 'Person',
    ...overrides,
  }),
});

describe('SocialTokenVerifier', () => {
  let verifier: SocialTokenVerifier;

  beforeEach(() => {
    jest.clearAllMocks();
    verifier = new SocialTokenVerifier(
      config({ GOOGLE_CLIENT_ID: 'google-client', APPLE_CLIENT_ID: 'apple-client' }) as any,
    );
  });

  describe('Google', () => {
    it('returns sub + verified email', async () => {
      mockGoogleVerify.mockResolvedValue(googlePayload());

      await expect(verifier.verify(SocialProvider.GOOGLE, 'tok')).resolves.toEqual({
        provider: SocialProvider.GOOGLE,
        sub: 'g-sub',
        email: 'person@example.com',
        emailVerified: true,
        name: 'Person',
      });
      expect(mockGoogleVerify).toHaveBeenCalledWith({ idToken: 'tok', audience: 'google-client' });
    });

    it.each([false, undefined, 'true', 1])('rejects email_verified=%p', async (value) => {
      mockGoogleVerify.mockResolvedValue(googlePayload({ email_verified: value }));

      await expect(verifier.verify(SocialProvider.GOOGLE, 'tok')).rejects.toThrow(UnauthorizedException);
    });

    it('rejects a token without email or sub', async () => {
      mockGoogleVerify.mockResolvedValue(googlePayload({ email: undefined }));
      await expect(verifier.verify(SocialProvider.GOOGLE, 'tok')).rejects.toThrow(UnauthorizedException);

      mockGoogleVerify.mockResolvedValue(googlePayload({ sub: undefined }));
      await expect(verifier.verify(SocialProvider.GOOGLE, 'tok')).rejects.toThrow(UnauthorizedException);
    });

    it('turns a signature / audience failure into 401', async () => {
      mockGoogleVerify.mockRejectedValue(new Error('Wrong recipient'));

      await expect(verifier.verify(SocialProvider.GOOGLE, 'tok')).rejects.toThrow(UnauthorizedException);
    });

    it('is a 400 when Google is not configured', async () => {
      const unconfigured = new SocialTokenVerifier(config({}) as any);

      await expect(unconfigured.verify(SocialProvider.GOOGLE, 'tok')).rejects.toThrow(BadRequestException);
    });
  });

  describe('Apple', () => {
    it.each([true, 'true'])('accepts email_verified=%p as verified', async (value) => {
      mockAppleVerify.mockResolvedValue({ sub: 'a-sub', email: 'p@privaterelay.appleid.com', email_verified: value });

      const profile = await verifier.verify(SocialProvider.APPLE, 'tok', 'Pat');

      expect(profile).toMatchObject({ sub: 'a-sub', emailVerified: true, name: 'Pat' });
    });

    it.each([false, 'false'])('rejects a present but false email_verified=%p', async (value) => {
      mockAppleVerify.mockResolvedValue({ sub: 'a-sub', email: 'p@x.com', email_verified: value });

      await expect(verifier.verify(SocialProvider.APPLE, 'tok')).rejects.toThrow(UnauthorizedException);
    });

    it('treats an absent claim as NOT verified (usable for sub sign-in, never for linking by email)', async () => {
      mockAppleVerify.mockResolvedValue({ sub: 'a-sub', email: 'p@x.com' });

      const profile = await verifier.verify(SocialProvider.APPLE, 'tok');

      expect(profile.emailVerified).toBe(false);
      expect(profile.sub).toBe('a-sub');
    });

    it('allows a token without email (later Apple sign-ins)', async () => {
      mockAppleVerify.mockResolvedValue({ sub: 'a-sub' });

      const profile = await verifier.verify(SocialProvider.APPLE, 'tok');

      expect(profile.email).toBeUndefined();
      expect(profile.emailVerified).toBe(false);
    });

    it('rejects a token without sub', async () => {
      mockAppleVerify.mockResolvedValue({ email: 'p@x.com', email_verified: 'true' });

      await expect(verifier.verify(SocialProvider.APPLE, 'tok')).rejects.toThrow(UnauthorizedException);
    });
  });
});
