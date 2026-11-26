import {
  ForbiddenException,
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import {
  DELETE_REAUTH_POLICY,
  DELETE_REAUTH_SCOPE,
  DeletionReauthService,
  MAX_SOCIAL_TOKEN_AGE_SECONDS,
  readIssuedAtSeconds,
  USE_PASSWORD_MESSAGE,
  USE_SOCIAL_MESSAGE,
  WRONG_PASSWORD_LINKED_MESSAGE,
  WRONG_PASSWORD_MESSAGE,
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
  const redis = { isConnected: jest.fn() };
  const config = { get: jest.fn() };
  const replay = { assertFresh: jest.fn() };
  let service: DeletionReauthService;

  /** A password account (the default) and a social-only account (has_password false). */
  const passwordAccount = () => ({
    passwordHash,
    hasPassword: true,
    googleSub: 'g-sub-1',
    appleSub: null,
  });
  const socialOnlyAccount = () => ({
    passwordHash: '$2b$04$unguessablerandomhashunguessablerandomhashunguessablera',
    hasPassword: false,
    googleSub: 'g-sub-1',
    appleSub: null,
  });

  beforeEach(() => {
    jest.resetAllMocks();
    redis.isConnected.mockReturnValue(true);
    config.get.mockReturnValue('production');
    backoff.assertNotLocked.mockResolvedValue(undefined);
    backoff.recordFailure.mockResolvedValue(undefined);
    backoff.reset.mockResolvedValue(undefined);
    replay.assertFresh.mockResolvedValue(undefined);
    prisma.user.findUnique.mockResolvedValue(passwordAccount());
    service = new DeletionReauthService(
      prisma as never,
      verifier as never,
      backoff as never,
      redis as never,
      config as never,
      replay as never
    );
  });

  describe('missing proof', () => {
    it('rejects with 401 and a clear message when neither password nor token is sent', async () => {
      await expect(service.assertRecentAuth(USER_ID, {})).rejects.toThrow(UnauthorizedException);
      await expect(service.assertRecentAuth(USER_ID, {})).rejects.toThrow(/password/i);
      expect(backoff.recordFailure).not.toHaveBeenCalled(); // no guess was made
    });

    it('treats an empty password and a provider without a token as missing', async () => {
      await expect(service.assertRecentAuth(USER_ID, { password: '' })).rejects.toThrow(
        UnauthorizedException
      );
      await expect(
        service.assertRecentAuth(USER_ID, { socialProvider: SocialProvider.GOOGLE })
      ).rejects.toThrow(UnauthorizedException);
      expect(verifier.verify).not.toHaveBeenCalled();
    });

    it('works when the body is absent altogether', async () => {
      await expect(service.assertRecentAuth(USER_ID, undefined)).rejects.toThrow(
        UnauthorizedException
      );
    });
  });

  describe('password', () => {
    it('accepts the correct password and clears the failure counter', async () => {
      await expect(
        service.assertRecentAuth(USER_ID, { password: 'correct horse battery' })
      ).resolves.toBeUndefined();

      expect(backoff.reset).toHaveBeenCalledWith(DELETE_REAUTH_SCOPE, USER_ID);
      expect(backoff.recordFailure).not.toHaveBeenCalled();
    });

    it('rejects a wrong password with 401 and counts it against the user', async () => {
      await expect(service.assertRecentAuth(USER_ID, { password: 'wrong' })).rejects.toThrow(
        UnauthorizedException
      );

      expect(backoff.recordFailure).toHaveBeenCalledWith(
        DELETE_REAUTH_SCOPE,
        USER_ID,
        DELETE_REAUTH_POLICY
      );
      expect(backoff.reset).not.toHaveBeenCalled();
    });

    it('a wrong password on an account with a linked provider points to "Forgot password"', async () => {
      prisma.user.findUnique.mockResolvedValue(passwordAccount()); // googleSub set
      await expect(service.assertRecentAuth(USER_ID, { password: 'wrong' })).rejects.toThrow(
        WRONG_PASSWORD_LINKED_MESSAGE
      );
      expect(WRONG_PASSWORD_LINKED_MESSAGE).toMatch(/Forgot password/);
    });

    it('a wrong password on an account without a linked provider keeps the plain message', async () => {
      prisma.user.findUnique.mockResolvedValue({
        ...passwordAccount(),
        googleSub: null,
        appleSub: null,
      });
      await expect(service.assertRecentAuth(USER_ID, { password: 'wrong' })).rejects.toThrow(
        new UnauthorizedException(WRONG_PASSWORD_MESSAGE)
      );
    });

    it('a wrong password is never rescued by a social token in the same request', async () => {
      await expect(
        service.assertRecentAuth(USER_ID, {
          password: 'wrong',
          socialProvider: SocialProvider.GOOGLE,
          idToken: fakeJwt(nowSeconds()),
        })
      ).rejects.toThrow(UnauthorizedException);
      expect(verifier.verify).not.toHaveBeenCalled();
    });
  });

  describe('rate limit (per user)', () => {
    it('answers 429 from the lockout BEFORE any password is checked', async () => {
      backoff.assertNotLocked.mockRejectedValue(new HttpException('Too many failed attempts', 429));
      const compare = jest.spyOn(bcrypt, 'compare');

      await expect(
        service.assertRecentAuth(USER_ID, { password: 'correct horse battery' })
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

  describe('one kind of proof per account', () => {
    it('a password account must use the password: a valid social token is refused (and not even verified)', async () => {
      verifier.verify.mockResolvedValue({
        provider: 'google',
        sub: 'g-sub-1',
        emailVerified: true,
      });

      await expect(
        service.assertRecentAuth(USER_ID, {
          socialProvider: SocialProvider.GOOGLE,
          idToken: fakeJwt(nowSeconds()),
        })
      ).rejects.toThrow(USE_PASSWORD_MESSAGE);

      expect(verifier.verify).not.toHaveBeenCalled();
      expect(backoff.recordFailure).not.toHaveBeenCalled(); // nothing was guessed
    });

    it('a social-only account cannot use a password (the stored hash is unguessable): 401, no bcrypt', async () => {
      prisma.user.findUnique.mockResolvedValue(socialOnlyAccount());
      const compare = jest.spyOn(bcrypt, 'compare');

      await expect(service.assertRecentAuth(USER_ID, { password: 'anything' })).rejects.toThrow(
        USE_SOCIAL_MESSAGE
      );

      expect(compare).not.toHaveBeenCalled();
      expect(backoff.recordFailure).not.toHaveBeenCalled();
      compare.mockRestore();
    });

    it('a social-only account that also sends a password is judged by the token alone', async () => {
      prisma.user.findUnique.mockResolvedValue(socialOnlyAccount());
      verifier.verify.mockResolvedValue({
        provider: 'google',
        sub: 'g-sub-1',
        emailVerified: true,
      });

      await expect(
        service.assertRecentAuth(USER_ID, {
          password: 'ignored',
          socialProvider: SocialProvider.GOOGLE,
          idToken: fakeJwt(nowSeconds() - 10),
        })
      ).resolves.toBeUndefined();
    });
  });

  describe('fails closed when Redis is down', () => {
    it('answers 503 in a production-like environment, before anything is checked or deleted', async () => {
      redis.isConnected.mockReturnValue(false);

      await expect(
        service.assertRecentAuth(USER_ID, { password: 'correct horse battery' })
      ).rejects.toThrow(ServiceUnavailableException);

      expect(backoff.assertNotLocked).not.toHaveBeenCalled();
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('also when NODE_ENV is missing or misspelt', async () => {
      redis.isConnected.mockReturnValue(false);
      config.get.mockReturnValue(undefined);

      await expect(service.assertRecentAuth(USER_ID, { password: 'x' })).rejects.toThrow(
        ServiceUnavailableException
      );
    });

    it('lets development and test fall back to the in-process counters', async () => {
      redis.isConnected.mockReturnValue(false);
      config.get.mockReturnValue('development');

      await expect(
        service.assertRecentAuth(USER_ID, { password: 'correct horse battery' })
      ).resolves.toBeUndefined();
    });
  });

  describe('social ID token (social-only accounts)', () => {
    const token = () => fakeJwt(nowSeconds() - 30);

    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue(socialOnlyAccount());
    });

    it('accepts a fresh token whose sub is the one linked to the account', async () => {
      verifier.verify.mockResolvedValue({
        provider: 'google',
        sub: 'g-sub-1',
        emailVerified: true,
      });

      await expect(
        service.assertRecentAuth(USER_ID, {
          socialProvider: SocialProvider.GOOGLE,
          idToken: token(),
        })
      ).resolves.toBeUndefined();

      expect(verifier.verify).toHaveBeenCalledWith(SocialProvider.GOOGLE, expect.any(String));
      expect(backoff.reset).toHaveBeenCalled();
    });

    it('rejects (403) a valid token of a DIFFERENT social account', async () => {
      verifier.verify.mockResolvedValue({
        provider: 'google',
        sub: 'someone-else',
        emailVerified: true,
      });

      await expect(
        service.assertRecentAuth(USER_ID, {
          socialProvider: SocialProvider.GOOGLE,
          idToken: token(),
        })
      ).rejects.toThrow(ForbiddenException);
      expect(backoff.recordFailure).toHaveBeenCalled();
    });

    it('rejects (403) a provider that is not linked to the account at all', async () => {
      verifier.verify.mockResolvedValue({ provider: 'apple', sub: 'a-sub', emailVerified: true });

      await expect(
        service.assertRecentAuth(USER_ID, {
          socialProvider: SocialProvider.APPLE,
          idToken: token(),
        })
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects (401) a token the verifier does not accept, and counts it', async () => {
      verifier.verify.mockRejectedValue(new UnauthorizedException('Invalid social login token'));

      await expect(
        service.assertRecentAuth(USER_ID, {
          socialProvider: SocialProvider.GOOGLE,
          idToken: 'forged',
        })
      ).rejects.toThrow(UnauthorizedException);
      expect(backoff.recordFailure).toHaveBeenCalledWith(
        DELETE_REAUTH_SCOPE,
        USER_ID,
        DELETE_REAUTH_POLICY
      );
    });

    it('rejects (401) a validly signed token that was issued too long ago (not a fresh sign-in)', async () => {
      verifier.verify.mockResolvedValue({
        provider: 'google',
        sub: 'g-sub-1',
        emailVerified: true,
      });
      const old = fakeJwt(nowSeconds() - MAX_SOCIAL_TOKEN_AGE_SECONDS - 120);

      await expect(
        service.assertRecentAuth(USER_ID, { socialProvider: SocialProvider.GOOGLE, idToken: old })
      ).rejects.toThrow(/too old/);
    });

    it('rejects a token without an iat claim and one issued in the future', async () => {
      verifier.verify.mockResolvedValue({
        provider: 'google',
        sub: 'g-sub-1',
        emailVerified: true,
      });

      await expect(
        service.assertRecentAuth(USER_ID, {
          socialProvider: SocialProvider.GOOGLE,
          idToken: fakeJwt(undefined),
        })
      ).rejects.toThrow(UnauthorizedException);
      await expect(
        service.assertRecentAuth(USER_ID, {
          socialProvider: SocialProvider.GOOGLE,
          idToken: fakeJwt(nowSeconds() + 3600),
        })
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('replay protection of the social ID token', () => {
    const profile = { provider: 'google', sub: 'g-sub-1', emailVerified: true, nonce: 'n-1' };
    const proof = (extra: Record<string, unknown> = {}) => ({
      socialProvider: SocialProvider.GOOGLE,
      idToken: fakeJwt(nowSeconds() - 30),
      ...extra,
    });

    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue(socialOnlyAccount());
      verifier.verify.mockResolvedValue(profile);
    });

    it('hands the profile, token, delete purpose, user id and nonce to the guard', async () => {
      const body = proof({ nonce: 'n-1' });

      await expect(service.assertRecentAuth(USER_ID, body)).resolves.toBeUndefined();

      expect(replay.assertFresh).toHaveBeenCalledWith(profile, body.idToken, {
        purpose: 'delete',
        userId: USER_ID,
        nonce: 'n-1',
      });
      expect(backoff.reset).toHaveBeenCalled();
    });

    it('a replayed token (SOCIAL_TOKEN_REUSED) is a 401, is counted toward the lockout and clears nothing', async () => {
      replay.assertFresh.mockRejectedValue(
        new UnauthorizedException({ code: 'SOCIAL_TOKEN_REUSED', message: 'used' })
      );

      await expect(service.assertRecentAuth(USER_ID, proof())).rejects.toMatchObject({
        response: { code: 'SOCIAL_TOKEN_REUSED' },
      });

      expect(backoff.recordFailure).toHaveBeenCalledWith(
        DELETE_REAUTH_SCOPE,
        USER_ID,
        DELETE_REAUTH_POLICY
      );
      expect(backoff.reset).not.toHaveBeenCalled();
    });

    it('a nonce that does not match (SOCIAL_NONCE_INVALID) is counted as well', async () => {
      replay.assertFresh.mockRejectedValue(
        new UnauthorizedException({ code: 'SOCIAL_NONCE_INVALID', message: 'nope' })
      );

      await expect(
        service.assertRecentAuth(USER_ID, proof({ nonce: 'bad' }))
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_NONCE_INVALID' } });

      expect(backoff.recordFailure).toHaveBeenCalledTimes(1);
    });

    it('SOCIAL_NONCE_REQUIRED (flag on, old client) is a 401 that is NOT counted: retrying never locks the user out', async () => {
      replay.assertFresh.mockRejectedValue(
        new UnauthorizedException({ code: 'SOCIAL_NONCE_REQUIRED', message: 'update' })
      );

      for (let attempt = 0; attempt < 10; attempt++) {
        await expect(service.assertRecentAuth(USER_ID, proof())).rejects.toMatchObject({
          response: { code: 'SOCIAL_NONCE_REQUIRED' },
        });
      }
      expect(backoff.recordFailure).not.toHaveBeenCalled();
      expect(backoff.reset).not.toHaveBeenCalled();
    });

    it('a 503 from the guard (Redis down) is not counted as a wrong proof', async () => {
      replay.assertFresh.mockRejectedValue(new ServiceUnavailableException('later'));

      await expect(service.assertRecentAuth(USER_ID, proof({ nonce: 'n-1' }))).rejects.toThrow(
        ServiceUnavailableException
      );
      expect(backoff.recordFailure).not.toHaveBeenCalled();
    });

    it('is not consulted when the token is stale or belongs to another account (older errors keep their meaning)', async () => {
      await expect(
        service.assertRecentAuth(USER_ID, proof({ idToken: fakeJwt(nowSeconds() - 3600) }))
      ).rejects.toThrow(/too old/);
      verifier.verify.mockResolvedValue({ ...profile, sub: 'someone-else' });
      await expect(service.assertRecentAuth(USER_ID, proof())).rejects.toThrow(ForbiddenException);

      expect(replay.assertFresh).not.toHaveBeenCalled();
    });

    it('is not consulted for a password proof', async () => {
      prisma.user.findUnique.mockResolvedValue(passwordAccount());

      await service.assertRecentAuth(USER_ID, { password: 'correct horse battery' });

      expect(replay.assertFresh).not.toHaveBeenCalled();
    });
  });

  it('throws 404 when the user does not exist', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.assertRecentAuth(USER_ID, { password: 'x' })).rejects.toThrow(
      NotFoundException
    );
  });
});
