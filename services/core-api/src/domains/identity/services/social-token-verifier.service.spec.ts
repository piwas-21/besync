/**
 * SocialTokenVerifier - email_verified enforcement and sub extraction
 */

import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SocialProvider } from '../dto/social-login.dto';
import { SocialTokenVerifier, parseClientIds } from './social-token-verifier.service';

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

const build = (values: Record<string, string>) =>
  new SocialTokenVerifier(config(values) as unknown as ConfigService);

const googlePayload = (overrides: Record<string, unknown> = {}) => ({
  getPayload: () => ({
    sub: 'g-sub',
    aud: 'google-client',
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
      config({ GOOGLE_CLIENT_ID: 'google-client', APPLE_CLIENT_ID: 'apple-client' }) as any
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
      expect(mockGoogleVerify).toHaveBeenCalledWith({
        idToken: 'tok',
        audience: ['google-client'],
      });
    });

    it.each([false, undefined, 'true', 1])('rejects email_verified=%p', async (value) => {
      mockGoogleVerify.mockResolvedValue(googlePayload({ email_verified: value }));

      await expect(verifier.verify(SocialProvider.GOOGLE, 'tok')).rejects.toThrow(
        UnauthorizedException
      );
    });

    it('passes the nonce claim and exp through (it does not compare them)', async () => {
      mockGoogleVerify.mockResolvedValue(googlePayload({ nonce: 'abc', exp: 1_900_000_000 }));

      const profile = await verifier.verify(SocialProvider.GOOGLE, 'tok');

      expect(profile).toMatchObject({ nonce: 'abc', expiresAt: 1_900_000_000 });
      expect(profile.nonceSupported).toBeUndefined();
      expect(mockGoogleVerify.mock.calls[0][0]).not.toHaveProperty('nonce');
    });

    it('rejects a token without email or sub', async () => {
      mockGoogleVerify.mockResolvedValue(googlePayload({ email: undefined }));
      await expect(verifier.verify(SocialProvider.GOOGLE, 'tok')).rejects.toThrow(
        UnauthorizedException
      );

      mockGoogleVerify.mockResolvedValue(googlePayload({ sub: undefined }));
      await expect(verifier.verify(SocialProvider.GOOGLE, 'tok')).rejects.toThrow(
        UnauthorizedException
      );
    });

    it('turns a signature / audience failure into 401', async () => {
      mockGoogleVerify.mockRejectedValue(new Error('Wrong recipient'));

      await expect(verifier.verify(SocialProvider.GOOGLE, 'tok')).rejects.toThrow(
        UnauthorizedException
      );
    });

    it('is a 400 when Google is not configured', async () => {
      const unconfigured = new SocialTokenVerifier(config({}) as any);

      await expect(unconfigured.verify(SocialProvider.GOOGLE, 'tok')).rejects.toThrow(
        BadRequestException
      );
    });
  });

  describe('Google multiple client ids', () => {
    const multi = () =>
      build({
        GOOGLE_CLIENT_IDS: ' ios-id , android-id,,web-id ',
        APPLE_CLIENT_IDS: 'app.bundle, web.service',
      });

    it.each(['ios-id', 'android-id', 'web-id'])('accepts a token issued to %s', async (aud) => {
      mockGoogleVerify.mockResolvedValue(googlePayload({ aud, azp: aud }));

      await expect(multi().verify(SocialProvider.GOOGLE, 'tok')).resolves.toMatchObject({
        sub: 'g-sub',
      });
      expect(mockGoogleVerify).toHaveBeenCalledWith({
        idToken: 'tok',
        audience: ['ios-id', 'android-id', 'web-id'],
      });
    });

    it('rejects an unknown aud', async () => {
      mockGoogleVerify.mockResolvedValue(googlePayload({ aud: 'evil-id' }));

      await expect(multi().verify(SocialProvider.GOOGLE, 'tok')).rejects.toThrow(
        UnauthorizedException
      );
    });

    it('rejects an azp that is not allowed even when aud is', async () => {
      mockGoogleVerify.mockResolvedValue(googlePayload({ aud: 'ios-id', azp: 'evil-id' }));

      await expect(multi().verify(SocialProvider.GOOGLE, 'tok')).rejects.toThrow(
        UnauthorizedException
      );
    });

    it('accepts a token without azp', async () => {
      mockGoogleVerify.mockResolvedValue(googlePayload({ aud: 'web-id' }));

      await expect(multi().verify(SocialProvider.GOOGLE, 'tok')).resolves.toBeDefined();
    });

    it('merges the legacy GOOGLE_CLIENT_ID with the list and de-duplicates', async () => {
      const merged = build({ GOOGLE_CLIENT_IDS: 'a,b', GOOGLE_CLIENT_ID: 'b' });
      mockGoogleVerify.mockResolvedValue(googlePayload({ aud: 'b' }));

      await merged.verify(SocialProvider.GOOGLE, 'tok');

      expect(mockGoogleVerify).toHaveBeenCalledWith({ idToken: 'tok', audience: ['a', 'b'] });
    });

    it('is a 400 when the list contains only empties', async () => {
      const empty = build({ GOOGLE_CLIENT_IDS: ' , ,' });

      await expect(empty.verify(SocialProvider.GOOGLE, 'tok')).rejects.toThrow(BadRequestException);
    });

    it('passes every Apple audience to the verifier', async () => {
      mockAppleVerify.mockResolvedValue({ sub: 'a-sub' });

      await multi().verify(SocialProvider.APPLE, 'tok');

      expect(mockAppleVerify).toHaveBeenCalledWith('tok', {
        audience: ['app.bundle', 'web.service'],
        ignoreExpiration: false,
      });
    });
  });

  describe('parseClientIds', () => {
    it('splits, trims, drops empties and duplicates', () => {
      expect(parseClientIds(' a, b ,,a,', 'c', undefined, '')).toEqual(['a', 'b', 'c']);
    });

    it('returns an empty list for nothing', () => {
      expect(parseClientIds(undefined, '', '  ')).toEqual([]);
    });
  });

  describe('Apple', () => {
    it.each([true, 'true'])('accepts email_verified=%p as verified', async (value) => {
      mockAppleVerify.mockResolvedValue({
        sub: 'a-sub',
        email: 'p@privaterelay.appleid.com',
        email_verified: value,
      });

      const profile = await verifier.verify(SocialProvider.APPLE, 'tok', 'Pat');

      expect(profile).toMatchObject({ sub: 'a-sub', emailVerified: true, name: 'Pat' });
    });

    it.each([false, 'false'])('rejects a present but false email_verified=%p', async (value) => {
      mockAppleVerify.mockResolvedValue({ sub: 'a-sub', email: 'p@x.com', email_verified: value });

      await expect(verifier.verify(SocialProvider.APPLE, 'tok')).rejects.toThrow(
        UnauthorizedException
      );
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

      await expect(verifier.verify(SocialProvider.APPLE, 'tok')).rejects.toThrow(
        UnauthorizedException
      );
    });

    it('passes the nonce claim, exp and nonce_supported through (it does not compare them)', async () => {
      mockAppleVerify.mockResolvedValue({
        sub: 'a-sub',
        nonce: 'hashed-nonce',
        nonce_supported: true,
        exp: 1_900_000_000,
      });

      const profile = await verifier.verify(SocialProvider.APPLE, 'tok');

      expect(profile).toMatchObject({
        nonce: 'hashed-nonce',
        nonceSupported: true,
        expiresAt: 1_900_000_000,
      });
      // no nonce option is handed to the library: the replay guard owns that comparison
      expect(mockAppleVerify.mock.calls[0][1]).not.toHaveProperty('nonce');
    });

    it.each([
      [false, false],
      ['false', false],
      ['true', true],
      [undefined, undefined],
      ['garbage', undefined],
    ])('reads nonce_supported=%p as %p', async (raw, expected) => {
      mockAppleVerify.mockResolvedValue({ sub: 'a-sub', nonce_supported: raw });

      const profile = await verifier.verify(SocialProvider.APPLE, 'tok');

      expect(profile.nonceSupported).toBe(expected);
    });

    it('leaves nonce and exp undefined when the token has none', async () => {
      mockAppleVerify.mockResolvedValue({ sub: 'a-sub' });

      const profile = await verifier.verify(SocialProvider.APPLE, 'tok');

      expect(profile.nonce).toBeUndefined();
      expect(profile.expiresAt).toBeUndefined();
    });
  });
});
