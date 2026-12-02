/**
 * AuthController - POST /auth/social/nonce, over HTTP.
 *
 * Real Fastify app with the real JwtAuthGuard, SocialNonceAuthGuard, ValidationPipe, global
 * ThrottlerGuard, SocialReplayGuard and RecordStoreService (on an in-memory Redis); only
 * AuthService is mocked.
 */

import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { Injectable, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import * as crypto from 'crypto';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthController } from './auth.controller';
import { AuthService } from '../services/auth.service';
import { SocialReplayGuard } from '../services/social-replay-guard.service';
import { SocialNonceAuthGuard } from '../guards/social-nonce-auth.guard';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { SocialProvider, SocialPurpose } from '../dto/social-login.dto';
import { RecordStoreService } from '../../../common/redis/record-store.service';
import { RedisService } from '../../../common/redis/redis.service';
import {
  createDisconnectedRedisService,
  createMockRedisService,
} from '../../../common/redis/testing/mock-redis';

const SECRET = 'test-secret';
const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const sha256Hex = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

@Injectable()
class TestJwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({ jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), secretOrKey: SECRET });
  }
  validate(payload: { sub: string }) {
    return { sub: payload.sub };
  }
}

const authService = { socialLogin: jest.fn(), linkSocial: jest.fn() };

interface BuildOptions {
  redis?: RedisService;
  nodeEnv?: string;
  throttleLimit?: number;
}

async function buildApp({
  redis = createMockRedisService(),
  nodeEnv = 'test',
  throttleLimit = 1000,
}: BuildOptions = {}) {
  const moduleRef = await Test.createTestingModule({
    imports: [
      PassportModule.register({ defaultStrategy: 'jwt' }),
      JwtModule.register({ secret: SECRET }),
      ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: throttleLimit }] }),
    ],
    controllers: [AuthController],
    providers: [
      TestJwtStrategy,
      JwtAuthGuard,
      SocialNonceAuthGuard,
      SocialReplayGuard,
      RecordStoreService,
      { provide: AuthService, useValue: authService },
      { provide: RedisService, useValue: redis },
      { provide: ConfigService, useValue: { get: (key: string) => ({ NODE_ENV: nodeEnv })[key] } },
      { provide: APP_GUARD, useClass: ThrottlerGuard },
    ],
  }).compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })
  );
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  const jwt = moduleRef.get(JwtService);
  const bearer = (id: string) => ({ authorization: `Bearer ${jwt.sign({ sub: id })}` });
  const requestNonce = (payload: unknown, headers: Record<string, string> = {}) =>
    app.inject({ method: 'POST', url: '/auth/social/nonce', headers, payload: payload as never });
  return { app, moduleRef, bearer, requestNonce, records: moduleRef.get(RecordStoreService) };
}

describe('POST /auth/social/nonce', () => {
  describe('purpose login (public)', () => {
    it('issues a single-use nonce without any token', async () => {
      const { app, requestNonce, records } = await buildApp();

      const res = await requestNonce({ purpose: 'login' });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.nonce).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(body.expiresIn).toBe(300);
      await expect(records.get(`social:nonce:${sha256Hex(body.nonce)}`)).resolves.toEqual({
        purpose: 'login',
        userId: '',
      });
      await app.close();
    });

    it('ignores a bearer token: a login nonce is never bound to a user', async () => {
      const { app, requestNonce, bearer, records } = await buildApp();

      const res = await requestNonce({ purpose: 'login' }, bearer(ME));

      expect(res.statusCode).toBe(200);
      await expect(
        records.get(`social:nonce:${sha256Hex(res.json().nonce)}`)
      ).resolves.toMatchObject({ userId: '' });
      await app.close();
    });
  });

  describe.each(['link', 'delete'])('purpose %s (JWT guarded, bound to the caller)', (purpose) => {
    it('is 401 without an access token and issues nothing', async () => {
      const { app, requestNonce } = await buildApp();
      const spy = jest.spyOn(SocialReplayGuard.prototype, 'issueNonce');

      const res = await requestNonce({ purpose });

      expect(res.statusCode).toBe(401);
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
      await app.close();
    });

    it('is 401 with a bad access token', async () => {
      const { app, requestNonce } = await buildApp();

      const res = await requestNonce({ purpose }, { authorization: 'Bearer not-a-jwt' });

      expect(res.statusCode).toBe(401);
      await app.close();
    });

    it('binds the nonce to req.user.sub, and another user cannot spend it', async () => {
      const { app, requestNonce, bearer, records, moduleRef } = await buildApp();

      const res = await requestNonce({ purpose }, bearer(ME));

      expect(res.statusCode).toBe(200);
      const { nonce } = res.json();
      await expect(records.get(`social:nonce:${sha256Hex(nonce)}`)).resolves.toEqual({
        purpose,
        userId: ME,
      });
      const guard = moduleRef.get(SocialReplayGuard);
      const profile = { provider: SocialProvider.GOOGLE, sub: 's', emailVerified: true, nonce };
      await expect(
        guard.assertFresh(profile, 'tok', {
          purpose: purpose as SocialPurpose,
          userId: OTHER,
          nonce,
        })
      ).rejects.toMatchObject({ response: { code: 'SOCIAL_NONCE_INVALID' } });
      await app.close();
    });

    it('the owner can spend it', async () => {
      const { app, requestNonce, bearer, moduleRef } = await buildApp();
      const { nonce } = (await requestNonce({ purpose }, bearer(ME))).json();
      const profile = { provider: SocialProvider.GOOGLE, sub: 's', emailVerified: true, nonce };

      await expect(
        moduleRef
          .get(SocialReplayGuard)
          .assertFresh(profile, 'tok', { purpose: purpose as SocialPurpose, userId: ME, nonce })
      ).resolves.toBeUndefined();
      await app.close();
    });
  });

  describe('validation', () => {
    it.each([{}, { purpose: 'admin' }, { purpose: 5 }, { purpose: 'login', userId: ME }])(
      'rejects the body %j with 400 (when allowed past the guard)',
      async (body) => {
        const { app, requestNonce, bearer } = await buildApp();

        const res = await requestNonce(body, bearer(ME));

        expect(res.statusCode).toBe(400);
        await app.close();
      }
    );

    it('an anonymous caller with an invalid or missing purpose gets 401, not a nonce', async () => {
      const { app, requestNonce } = await buildApp();

      expect((await requestNonce({ purpose: 'admin' })).statusCode).toBe(401);
      expect((await requestNonce({})).statusCode).toBe(401);
      await app.close();
    });
  });

  describe('throttling (global per-IP ThrottlerGuard, like /auth/social)', () => {
    it('answers 429 once the limit is used up', async () => {
      const { app, requestNonce } = await buildApp({ throttleLimit: 3 });

      for (let i = 0; i < 3; i++) {
        expect((await requestNonce({ purpose: 'login' })).statusCode).toBe(200);
      }
      const res = await requestNonce({ purpose: 'login' });

      expect(res.statusCode).toBe(429);
      await app.close();
    });

    it('is not exempt from throttling (no SkipThrottle on the route)', () => {
      const handler = AuthController.prototype.socialNonce;
      const keys = Reflect.getMetadataKeys(handler).filter((key) => String(key).includes('SKIP'));
      expect(keys).toEqual([]);
    });
  });

  describe('Redis down', () => {
    it('answers 503 in a production-like environment instead of issuing an unverifiable nonce', async () => {
      const { app, requestNonce } = await buildApp({
        redis: createDisconnectedRedisService(),
        nodeEnv: 'production',
      });

      const res = await requestNonce({ purpose: 'login' });

      expect(res.statusCode).toBe(503);
      await app.close();
    });

    it('works on the in-memory fallback in development', async () => {
      const { app, requestNonce } = await buildApp({
        redis: createDisconnectedRedisService(),
        nodeEnv: 'development',
      });

      expect((await requestNonce({ purpose: 'login' })).statusCode).toBe(200);
      await app.close();
    });
  });

  describe('the sibling endpoints take the optional nonce field', () => {
    it('POST /auth/social passes the nonce through to the service', async () => {
      const { app } = await buildApp();
      authService.socialLogin.mockResolvedValue({ ok: true });

      const res = await app.inject({
        method: 'POST',
        url: '/auth/social',
        payload: { provider: 'google', idToken: 'tok', nonce: 'abc' },
      });

      expect(res.statusCode).toBe(200);
      expect(authService.socialLogin).toHaveBeenCalledWith(
        expect.objectContaining({ idToken: 'tok', nonce: 'abc' })
      );
      await app.close();
    });

    it('POST /auth/social/link binds to the caller and passes the nonce', async () => {
      const { app, bearer } = await buildApp();
      authService.linkSocial.mockResolvedValue({ success: true });

      const res = await app.inject({
        method: 'POST',
        url: '/auth/social/link',
        headers: bearer(ME),
        payload: { provider: 'google', idToken: 'tok', nonce: 'abc' },
      });

      expect(res.statusCode).toBe(200);
      expect(authService.linkSocial).toHaveBeenCalledWith(
        ME,
        expect.objectContaining({ nonce: 'abc' })
      );
      await app.close();
    });

    it('POST /auth/social rejects an over-long nonce', async () => {
      const { app } = await buildApp();

      const res = await app.inject({
        method: 'POST',
        url: '/auth/social',
        payload: { provider: 'google', idToken: 'tok', nonce: 'n'.repeat(129) },
      });

      expect(res.statusCode).toBe(400);
      await app.close();
    });
  });
});
