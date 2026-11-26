import { ForbiddenException, HttpException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import {
  DELETE_REAUTH_POLICY,
  DELETE_REAUTH_SCOPE,
  DeletionReauthService,
  MAX_SOCIAL_TOKEN_AGE_SECONDS,
  readIssuedAtSeconds,
} from './deletion-reauth.service';
import { SocialProvider } from '../dto/social-login.dto';

const USER_ID = '11111111-1111-4111-8111-111111111111';

function fakeJwt(iat: number | undefined): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'RS256' })}.${encode(iat === undefined ? { sub: 's' } : { sub: 's', iat })}.sig`;
}
const nowSeconds = () => Math.floor(Date.now() / 1000);

describe('readIssuedAtSeconds', () => {
  it('reads iat, and returns null for garbage or a missing claim', () => {
    expect(readIssuedAtSeconds(fakeJwt(1234))).toBe(1234);
    expect(readIssuedAtSeconds(fakeJwt(undefined))).toBeNull();
    expect(readIssuedAtSeconds('not-a-jwt')).toBeNull();
    expect(readIssuedAtSeconds('a.%%%.c')).toBeNull();
  });
});

describe('DeletionReauthService', () => {
  const passwordHash = bcrypt.hashSync('correct horse battery', 4);
  const prisma = { user: { findUnique: jest.fn() } };
  const verifier = { verify: jest.fn() };
  const backoff = {
    assertNotLocked: jest.fn(),
    recordFailure: jest.fn(),
    reset: jest.fn(),
  };
  let service: DeletionReauthService;

  beforeEach(() => {
    jest.resetAllMocks();
    backoff.assertNotLocked.mockResolvedValue(undefined);
    backoff.recordFailure.mockResolvedValue(undefined);
    backoff.reset.mockResolvedValue(undefined);
    prisma.user.findUnique.mockResolvedValue({ passwordHash, googleSub: 'g-sub-1', appleSub: null });
    service = new DeletionReauthService(prisma as never, verifier as never, backoff as never);
  });

  describe('missing proof', () => {
    it('rejects with 401 and a clear message when neither password nor token is sent', async () => {
      await expect(service.assertRecentAuth(USER_ID, {})).rejects.toThrow(UnauthorizedException);
      await expect(service.assertRecentAuth(USER_ID, {})).rejects.toThrow(/password/i);
      expect(backoff.recordFailure).not.toHaveBeenCalled(); // no guess was made
    });

    it('treats an empty password and a provider without a token as missing', async () => {
      await expect(service.assertRecentAuth(USER_ID, { password: '' })).rejects.toThrow(UnauthorizedException);
      await expect(
        service.assertRecentAuth(USER_ID, { socialProvider: SocialProvider.GOOGLE }),
      ).rejects.toThrow(UnauthorizedException);
      expect(verifier.verify).not.toHaveBeenCalled();
    });

    it('works when the body is absent altogether', async () => {
      await expect(service.assertRecentAuth(USER_ID, undefined)).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('password', () => {
    it('accepts the correct password and clears the failure counter', async () => {
      await expect(
        service.assertRecentAuth(USER_ID, { password: 'correct horse battery' }),
      ).resolves.toBeUndefined();

      expect(backoff.reset).toHaveBeenCalledWith(DELETE_REAUTH_SCOPE, USER_ID);
      expect(backoff.recordFailure).not.toHaveBeenCalled();
    });

    it('rejects a wrong password with 401 and counts it against the user', async () => {
      await expect(service.assertRecentAuth(USER_ID, { password: 'wrong' })).rejects.toThrow(
        UnauthorizedException,
      );

      expect(backoff.recordFailure).toHaveBeenCalledWith(DELETE_REAUTH_SCOPE, USER_ID, DELETE_REAUTH_POLICY);
      expect(backoff.reset).not.toHaveBeenCalled();
    });

    it('a wrong password is never rescued by a social token in the same request', async () => {
      await expect(
        service.assertRecentAuth(USER_ID, {
          password: 'wrong',
          socialProvider: SocialProvider.GOOGLE,
          idToken: fakeJwt(nowSeconds()),
        }),
      ).rejects.toThrow(UnauthorizedException);
      expect(verifier.verify).not.toHaveBeenCalled();
    });
  });

  describe('rate limit (per user)', () => {
    it('answers 429 from the lockout BEFORE any password is checked', async () => {
      backoff.assertNotLocked.mockRejectedValue(new HttpException('Too many failed attempts', 429));
      const compare = jest.spyOn(bcrypt, 'compare');

      await expect(
        service.assertRecentAuth(USER_ID, { password: 'correct horse battery' }),
      ).rejects.toMatchObject({ status: 429 });

      expect(backoff.assertNotLocked).toHaveBeenCalledWith(DELETE_REAUTH_SCOPE, USER_ID);
      expect(compare).not.toHaveBeenCalled();
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      compare.mockRestore();
    });

    it('locks after 5 failures in 15 minutes, 15 minute base lock', () => {
      expect(DELETE_REAUTH_POLICY).toMatchObject({
        maxFailures: 5,
        windowSeconds: 15 * 60,
        baseLockSeconds: 15 * 60,
      });
    });
  });

  describe('social ID token', () => {
    const token = () => fakeJwt(nowSeconds() - 30);

    it('accepts a fresh token whose sub is the one linked to the account', async () => {
      verifier.verify.mockResolvedValue({ provider: 'google', sub: 'g-sub-1', emailVerified: true });

      await expect(
        service.assertRecentAuth(USER_ID, { socialProvider: SocialProvider.GOOGLE, idToken: token() }),
      ).resolves.toBeUndefined();

      expect(verifier.verify).toHaveBeenCalledWith(SocialProvider.GOOGLE, expect.any(String));
      expect(backoff.reset).toHaveBeenCalled();
    });

    it('rejects (403) a valid token of a DIFFERENT social account', async () => {
      verifier.verify.mockResolvedValue({ provider: 'google', sub: 'someone-else', emailVerified: true });

      await expect(
        service.assertRecentAuth(USER_ID, { socialProvider: SocialProvider.GOOGLE, idToken: token() }),
      ).rejects.toThrow(ForbiddenException);
      expect(backoff.recordFailure).toHaveBeenCalled();
    });

    it('rejects (403) a provider that is not linked to the account at all', async () => {
      verifier.verify.mockResolvedValue({ provider: 'apple', sub: 'a-sub', emailVerified: true });

      await expect(
        service.assertRecentAuth(USER_ID, { socialProvider: SocialProvider.APPLE, idToken: token() }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects (401) a token the verifier does not accept, and counts it', async () => {
      verifier.verify.mockRejectedValue(new UnauthorizedException('Invalid social login token'));

      await expect(
        service.assertRecentAuth(USER_ID, { socialProvider: SocialProvider.GOOGLE, idToken: 'forged' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(backoff.recordFailure).toHaveBeenCalledWith(DELETE_REAUTH_SCOPE, USER_ID, DELETE_REAUTH_POLICY);
    });

    it('rejects (401) a validly signed token that was issued too long ago (not a fresh sign-in)', async () => {
      verifier.verify.mockResolvedValue({ provider: 'google', sub: 'g-sub-1', emailVerified: true });
      const old = fakeJwt(nowSeconds() - MAX_SOCIAL_TOKEN_AGE_SECONDS - 120);

      await expect(
        service.assertRecentAuth(USER_ID, { socialProvider: SocialProvider.GOOGLE, idToken: old }),
      ).rejects.toThrow(/too old/);
    });

    it('rejects a token without an iat claim and one issued in the future', async () => {
      verifier.verify.mockResolvedValue({ provider: 'google', sub: 'g-sub-1', emailVerified: true });

      await expect(
        service.assertRecentAuth(USER_ID, {
          socialProvider: SocialProvider.GOOGLE,
          idToken: fakeJwt(undefined),
        }),
      ).rejects.toThrow(UnauthorizedException);
      await expect(
        service.assertRecentAuth(USER_ID, {
          socialProvider: SocialProvider.GOOGLE,
          idToken: fakeJwt(nowSeconds() + 3600),
        }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  it('throws 404 when the user does not exist', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.assertRecentAuth(USER_ID, { password: 'x' })).rejects.toThrow(NotFoundException);
  });
});
