/**
 * SocialReplayGuard - nonce verification and single-use token burn.
 *
 * Runs against the real RecordStoreService on ioredis-mock (the same Lua / SET NX the production
 * store uses); the Redis-down cases use a disconnected RedisService.
 */

import { Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import * as crypto from 'crypto';
import { RecordStoreService } from '../../../common/redis/record-store.service';
import {
  connectSecondInstance,
  createDisconnectedRedisService,
  createMockRedisService,
} from '../../../common/redis/testing/mock-redis';
import { SocialProvider, SocialPurpose } from '../dto/social-login.dto';
import {
  SOCIAL_NONCE_INVALID_MESSAGE,
  SOCIAL_NONCE_REQUIRED_MESSAGE,
  SOCIAL_NONCE_TTL_SECONDS,
  SOCIAL_TOKEN_REUSED_MESSAGE,
  SocialReplayGuard,
} from './social-replay-guard.service';
import { SocialProfile } from './social-token-verifier.service';

const NOW = new Date('2026-01-01T00:00:00Z');
const nowSeconds = () => Math.floor(Date.now() / 1000);
const sha256Hex = (value: string) => crypto.createHash('sha256').update(value).digest('hex');
const USER = '11111111-1111-4111-8111-111111111111';
const OTHER_USER = '22222222-2222-4222-8222-222222222222';

const profile = (overrides: Partial<SocialProfile> = {}): SocialProfile => ({
  provider: SocialProvider.GOOGLE,
  sub: 'g-sub',
  email: 'p@example.com',
  emailVerified: true,
  expiresAt: nowSeconds() + 600,
  ...overrides,
});

function build(
  redis = createMockRedisService(),
  env: Record<string, string> = { NODE_ENV: 'test' }
) {
  const records = new RecordStoreService(redis);
  const config = { get: (key: string) => env[key] };
  const guard = new SocialReplayGuard(records, redis, config as never);
  return { guard, records, redis };
}

async function codeOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return (error as UnauthorizedException).getResponse();
  }
  return undefined;
}

describe('SocialReplayGuard', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick'] });
    jest.setSystemTime(NOW);
  });
  afterEach(() => jest.useRealTimers());

  describe('issueNonce', () => {
    it('returns 32 random bytes as base64url and its lifetime', async () => {
      const { guard } = build();

      const first = await guard.issueNonce(SocialPurpose.LOGIN);
      const second = await guard.issueNonce(SocialPurpose.LOGIN);

      expect(first.nonce).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(first.expiresIn).toBe(SOCIAL_NONCE_TTL_SECONDS);
      expect(SOCIAL_NONCE_TTL_SECONDS).toBe(300);
      expect(second.nonce).not.toBe(first.nonce);
    });

    it('stores the record under the hash of the nonce, never the nonce itself', async () => {
      const { guard, records } = build();

      const { nonce } = await guard.issueNonce(SocialPurpose.LINK, USER);

      await expect(records.get(`social:nonce:${sha256Hex(nonce)}`)).resolves.toEqual({
        purpose: 'link',
        userId: USER,
      });
      await expect(records.get(`social:nonce:${nonce}`)).resolves.toBeNull();
    });

    it('fails closed (503) in production while Redis is down', async () => {
      const { guard } = build(createDisconnectedRedisService(), { NODE_ENV: 'production' });

      await expect(guard.issueNonce(SocialPurpose.LOGIN)).rejects.toThrow(
        ServiceUnavailableException
      );
    });

    it('fails closed (503) in production when Redis is connected but the nonce write fails, and keeps no local copy', async () => {
      const redis = createMockRedisService();
      jest.spyOn(redis, 'hsetWithTtl').mockRejectedValue(new Error('READONLY'));
      const { guard, records } = build(redis, { NODE_ENV: 'production' });
      jest.spyOn((records as unknown as { logger: Logger }).logger, 'error').mockImplementation();
      const create = jest.spyOn(records, 'create');

      await expect(guard.issueNonce(SocialPurpose.LOGIN)).rejects.toThrow(
        ServiceUnavailableException
      );

      const key = create.mock.calls[0]?.[0] ?? '';
      await expect(records.get(key)).resolves.toBeNull();
    });

    it('keeps the in-memory fallback in development when the nonce write fails', async () => {
      const redis = createMockRedisService();
      jest.spyOn(redis, 'hsetWithTtl').mockRejectedValue(new Error('READONLY'));
      const { guard, records } = build(redis, { NODE_ENV: 'development' });
      jest.spyOn((records as unknown as { logger: Logger }).logger, 'error').mockImplementation();

      await expect(guard.issueNonce(SocialPurpose.LOGIN)).resolves.toMatchObject({
        expiresIn: 300,
      });
    });

    it('fails closed when NODE_ENV is unset (production-like)', async () => {
      const { guard } = build(createDisconnectedRedisService(), {});

      await expect(guard.issueNonce(SocialPurpose.LOGIN)).rejects.toThrow(
        ServiceUnavailableException
      );
    });

    it('works on the in-memory fallback in development / test', async () => {
      const { guard } = build(createDisconnectedRedisService());
      const { nonce } = await guard.issueNonce(SocialPurpose.LOGIN);

      await expect(
        guard.assertFresh(profile({ nonce }), 'tok', { purpose: SocialPurpose.LOGIN, nonce })
      ).resolves.toBeUndefined();
    });
  });

  describe('assertFresh with a nonce', () => {
    const login = (nonce: string) => ({ purpose: SocialPurpose.LOGIN, nonce });

    it('accepts a token whose claim equals the raw nonce', async () => {
      const { guard } = build();
      const { nonce } = await guard.issueNonce(SocialPurpose.LOGIN);

      await expect(
        guard.assertFresh(profile({ nonce }), 'tok', login(nonce))
      ).resolves.toBeUndefined();
    });

    it('accepts a token whose claim is sha256hex(nonce) (Apple)', async () => {
      const { guard } = build();
      const { nonce } = await guard.issueNonce(SocialPurpose.LOGIN);

      await expect(
        guard.assertFresh(
          profile({ provider: SocialProvider.APPLE, nonce: sha256Hex(nonce) }),
          'tok',
          login(nonce)
        )
      ).resolves.toBeUndefined();
    });

    it('rejects a claim that is neither, with SOCIAL_NONCE_INVALID, and the nonce is spent', async () => {
      const { guard } = build();
      const { nonce } = await guard.issueNonce(SocialPurpose.LOGIN);

      const body = await codeOf(
        guard.assertFresh(profile({ nonce: 'other' }), 'tok', login(nonce))
      );

      expect(body).toEqual({
        statusCode: 401,
        error: 'Unauthorized',
        code: 'SOCIAL_NONCE_INVALID',
        message: SOCIAL_NONCE_INVALID_MESSAGE,
      });
      // a second try with the right token cannot reuse the nonce
      await expect(
        guard.assertFresh(profile({ nonce }), 'tok2', login(nonce))
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_NONCE_INVALID' } });
    });

    it('rejects a token that carries no nonce claim when one was sent', async () => {
      const { guard } = build();
      const { nonce } = await guard.issueNonce(SocialPurpose.LOGIN);

      await expect(
        guard.assertFresh(profile({ nonce: undefined }), 'tok', login(nonce))
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_NONCE_INVALID' } });
    });

    it('rejects a nonce that was never issued', async () => {
      const { guard } = build();

      await expect(
        guard.assertFresh(profile({ nonce: 'made-up' }), 'tok', login('made-up'))
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_NONCE_INVALID' } });
    });

    it('rejects a nonce issued for another purpose', async () => {
      const { guard } = build();
      const { nonce } = await guard.issueNonce(SocialPurpose.LOGIN);

      await expect(
        guard.assertFresh(profile({ nonce }), 'tok', { purpose: SocialPurpose.DELETE, nonce })
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_NONCE_INVALID' } });
    });

    it('rejects a link / delete nonce presented for another user', async () => {
      const { guard } = build();
      const { nonce } = await guard.issueNonce(SocialPurpose.DELETE, USER);

      await expect(
        guard.assertFresh(profile({ nonce }), 'tok', {
          purpose: SocialPurpose.DELETE,
          userId: OTHER_USER,
          nonce,
        })
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_NONCE_INVALID' } });
    });

    it('rejects a user-bound nonce used without a user (login purpose mismatch)', async () => {
      const { guard } = build();
      const { nonce } = await guard.issueNonce(SocialPurpose.LINK, USER);

      await expect(
        guard.assertFresh(profile({ nonce }), 'tok', { purpose: SocialPurpose.LINK, nonce })
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_NONCE_INVALID' } });
    });

    it('accepts a link nonce for the user it was issued to', async () => {
      const { guard } = build();
      const { nonce } = await guard.issueNonce(SocialPurpose.LINK, USER);

      await expect(
        guard.assertFresh(profile({ nonce }), 'tok', {
          purpose: SocialPurpose.LINK,
          userId: USER,
          nonce,
        })
      ).resolves.toBeUndefined();
    });

    it('rejects an expired nonce', async () => {
      const { guard } = build();
      const { nonce } = await guard.issueNonce(SocialPurpose.LOGIN);

      jest.advanceTimersByTime(SOCIAL_NONCE_TTL_SECONDS * 1000 + 1);

      await expect(
        guard.assertFresh(profile({ nonce, expiresAt: nowSeconds() + 600 }), 'tok', login(nonce))
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_NONCE_INVALID' } });
    });

    it('rejects a reused nonce, even with a different token', async () => {
      const { guard } = build();
      const { nonce } = await guard.issueNonce(SocialPurpose.LOGIN);
      await guard.assertFresh(profile({ nonce }), 'tok-1', login(nonce));

      await expect(
        guard.assertFresh(profile({ nonce }), 'tok-2', login(nonce))
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_NONCE_INVALID' } });
    });

    it('two concurrent uses of one nonce on two instances: exactly one wins', async () => {
      const redisA = createMockRedisService();
      const a = build(redisA).guard;
      const b = build(connectSecondInstance(redisA)).guard;
      const { nonce } = await a.issueNonce(SocialPurpose.LOGIN);

      const results = await Promise.allSettled([
        a.assertFresh(profile({ nonce }), 'tok-a', login(nonce)),
        b.assertFresh(profile({ nonce }), 'tok-b', login(nonce)),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    });

    it('fails closed (503) in production while Redis is down, instead of trusting a local nonce', async () => {
      const { guard } = build(createDisconnectedRedisService(), { NODE_ENV: 'production' });

      await expect(guard.assertFresh(profile({ nonce: 'n' }), 'tok', login('n'))).rejects.toThrow(
        ServiceUnavailableException
      );
    });

    it('Apple without nonce support is treated as a legacy token (accepted with the flag off)', async () => {
      const { guard } = build();
      const { nonce } = await guard.issueNonce(SocialPurpose.LOGIN);

      await expect(
        guard.assertFresh(
          profile({ provider: SocialProvider.APPLE, nonce: undefined, nonceSupported: false }),
          'tok',
          login(nonce)
        )
      ).resolves.toBeUndefined();
    });

    it('Apple without nonce support but WITH a nonce claim still has the claim compared', async () => {
      const { guard } = build();
      const { nonce } = await guard.issueNonce(SocialPurpose.LOGIN);

      await expect(
        guard.assertFresh(
          profile({ provider: SocialProvider.APPLE, nonce: 'wrong', nonceSupported: false }),
          'tok',
          login(nonce)
        )
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_NONCE_INVALID' } });
    });

    it('Apple without nonce support is refused when the nonce is required', async () => {
      const { guard } = build(undefined, { NODE_ENV: 'test', SOCIAL_NONCE_REQUIRED: 'true' });
      const { nonce } = await guard.issueNonce(SocialPurpose.LOGIN);

      await expect(
        guard.assertFresh(
          profile({ provider: SocialProvider.APPLE, nonce: undefined, nonceSupported: false }),
          'tok',
          login(nonce)
        )
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_NONCE_REQUIRED' } });
    });
  });

  describe('token burn', () => {
    const noNonce = { purpose: SocialPurpose.LOGIN };

    it('accepts a token once and refuses the second use with SOCIAL_TOKEN_REUSED', async () => {
      const { guard } = build();

      await expect(guard.assertFresh(profile(), 'tok', noNonce)).resolves.toBeUndefined();
      const body = await codeOf(guard.assertFresh(profile(), 'tok', noNonce));

      expect(body).toEqual({
        statusCode: 401,
        error: 'Unauthorized',
        code: 'SOCIAL_TOKEN_REUSED',
        message: SOCIAL_TOKEN_REUSED_MESSAGE,
      });
    });

    it('a replay is refused for every purpose (login, link, delete share the burn)', async () => {
      const { guard } = build();
      await guard.assertFresh(profile(), 'tok', { purpose: SocialPurpose.LOGIN });

      for (const purpose of [SocialPurpose.LINK, SocialPurpose.DELETE]) {
        await expect(
          guard.assertFresh(profile(), 'tok', { purpose, userId: USER })
        ).rejects.toMatchObject({ response: { code: 'SOCIAL_TOKEN_REUSED' } });
      }
    });

    it('different tokens are independent', async () => {
      const { guard } = build();

      await guard.assertFresh(profile(), 'tok-1', noNonce);

      await expect(guard.assertFresh(profile(), 'tok-2', noNonce)).resolves.toBeUndefined();
    });

    it('a replay with a valid fresh nonce is still refused (the token was already burned)', async () => {
      const { guard } = build();
      const first = await guard.issueNonce(SocialPurpose.LOGIN);
      await guard.assertFresh(profile({ nonce: first.nonce }), 'tok', {
        purpose: SocialPurpose.LOGIN,
        nonce: first.nonce,
      });
      const second = await guard.issueNonce(SocialPurpose.LOGIN);

      await expect(
        guard.assertFresh(profile({ nonce: first.nonce }), 'tok', {
          purpose: SocialPurpose.LOGIN,
          nonce: first.nonce,
        })
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_NONCE_INVALID' } });
      // and with a nonce that matches the (replayed) token claim the burn catches it
      await expect(
        guard.assertFresh(profile({ nonce: second.nonce }), 'tok', {
          purpose: SocialPurpose.LOGIN,
          nonce: second.nonce,
        })
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_TOKEN_REUSED' } });
    });

    it('stores a hash under social:idt:{provider}:{sha256hex(token)}, never the token', async () => {
      const { guard, records } = build();
      await guard.assertFresh(profile(), 'secret-token', noNonce);

      await expect(
        records.claimOnce(`social:idt:google:${sha256Hex('secret-token')}`, 1000)
      ).resolves.toBe(false);
      await expect(records.claimOnce('social:idt:google:secret-token', 1000)).resolves.toBe(true);
    });

    it('the same token string under another provider is a different key', async () => {
      const { guard } = build();
      await guard.assertFresh(profile(), 'tok', noNonce);

      await expect(
        guard.assertFresh(profile({ provider: SocialProvider.APPLE }), 'tok', noNonce)
      ).resolves.toBeUndefined();
    });

    it('two concurrent uses of one token on two instances: exactly one wins', async () => {
      const redisA = createMockRedisService();
      const a = build(redisA).guard;
      const b = build(connectSecondInstance(redisA)).guard;

      const results = await Promise.allSettled([
        a.assertFresh(profile(), 'tok', noNonce),
        b.assertFresh(profile(), 'tok', noNonce),
      ]);

      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    });

    describe('memory of a burned token is clamp(exp - now + 60, 60, 3660) seconds', () => {
      const ttlFor = async (expiresAt: number | undefined): Promise<number> => {
        const { guard, records } = build();
        const claim = jest.spyOn(records, 'claimOnce');
        await guard.assertFresh(profile({ expiresAt }), 'tok', noNonce);
        return (claim.mock.calls[0]?.[1] ?? Number.NaN) / 1000;
      };

      it.each([
        ['expires in 10 minutes', () => nowSeconds() + 600, 660],
        ['expires in 1 hour', () => nowSeconds() + 3600, 3660],
        ['expires far in the future', () => nowSeconds() + 86_400, 3660],
        ['already expired a minute ago', () => nowSeconds() - 60, 60],
        ['expired long ago', () => nowSeconds() - 86_400, 60],
        ['no exp claim', () => undefined, 3660],
      ])('%s', async (_label, exp, expected) => {
        await expect(ttlFor(exp())).resolves.toBe(expected);
      });
    });

    it('the burn degrades to per-instance memory when Redis is down in production (no 503)', async () => {
      const { guard } = build(createDisconnectedRedisService(), { NODE_ENV: 'production' });

      await expect(guard.assertFresh(profile(), 'tok', noNonce)).resolves.toBeUndefined();
      await expect(guard.assertFresh(profile(), 'tok', noNonce)).rejects.toMatchObject({
        response: { code: 'SOCIAL_TOKEN_REUSED' },
      });
    });
  });

  describe('legacy clients (no nonce)', () => {
    const noNonce = { purpose: SocialPurpose.LOGIN };

    it('are accepted once while SOCIAL_NONCE_REQUIRED is off (unset)', async () => {
      const { guard } = build();

      await expect(guard.assertFresh(profile(), 'tok', noNonce)).resolves.toBeUndefined();
    });

    it.each(['false', '', 'no'])('are accepted while SOCIAL_NONCE_REQUIRED=%p', async (value) => {
      const { guard } = build(undefined, { NODE_ENV: 'test', SOCIAL_NONCE_REQUIRED: value });

      await expect(guard.assertFresh(profile(), 'tok', noNonce)).resolves.toBeUndefined();
    });

    it.each(['true', 'TRUE', ' true '])(
      'are rejected with SOCIAL_NONCE_REQUIRED when the flag is %p, and the token is not burned',
      async (value) => {
        const { guard, records } = build(undefined, {
          NODE_ENV: 'test',
          SOCIAL_NONCE_REQUIRED: value,
        });
        const claim = jest.spyOn(records, 'claimOnce');

        const body = await codeOf(guard.assertFresh(profile(), 'tok', noNonce));

        expect(body).toEqual({
          statusCode: 401,
          error: 'Unauthorized',
          code: 'SOCIAL_NONCE_REQUIRED',
          message: SOCIAL_NONCE_REQUIRED_MESSAGE,
        });
        expect(claim).not.toHaveBeenCalled();
      }
    );

    it('with the flag on, a valid nonce is accepted', async () => {
      const { guard } = build(undefined, { NODE_ENV: 'test', SOCIAL_NONCE_REQUIRED: 'true' });
      const { nonce } = await guard.issueNonce(SocialPurpose.LOGIN);

      await expect(
        guard.assertFresh(profile({ nonce }), 'tok', { purpose: SocialPurpose.LOGIN, nonce })
      ).resolves.toBeUndefined();
    });

    it('an empty nonce string counts as not sent', async () => {
      const { guard } = build(undefined, { NODE_ENV: 'test', SOCIAL_NONCE_REQUIRED: 'true' });

      await expect(
        guard.assertFresh(profile(), 'tok', { purpose: SocialPurpose.LOGIN, nonce: '' })
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_NONCE_REQUIRED' } });
    });
  });
});
