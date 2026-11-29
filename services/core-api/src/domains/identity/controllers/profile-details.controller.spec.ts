/**
 * Profile details routes (T-114), over real HTTP routing (Fastify inject) with the same global
 * ValidationPipe as main.ts: GET /profiles/options is not swallowed by GET /profiles/:id,
 * PATCH rejects religion/politics, the sensitive endpoints validate :field and consent.
 */

import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { ProfileController, PROFILE_VIEW_RATE_LIMIT } from './profile.controller';
import { ProfileSensitiveController } from './profile-sensitive.controller';
import { ProfileService } from '../services/profile.service';
import { SensitiveProfileService } from '../services/sensitive-profile.service';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { Reflector } from '@nestjs/core';
import { ThrottlerException } from '@nestjs/throttler';
import { UserThrottlerGuard } from '../../safety/guards/user-throttler.guard';
import { RedisService } from '../../../common/redis/redis.service';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import { createMockRedisService } from '../../../common/redis/testing/mock-redis';

const VIEWER = 'viewer-1';
const UUID = '550e8400-e29b-41d4-a716-446655440000';

const profileService = {
  findByUserId: jest.fn(),
  findPublicById: jest.fn(),
  update: jest.fn(),
};
const sensitiveService = { set: jest.fn(), withdraw: jest.fn() };

describe('Profile details routes (T-114)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ProfileController, ProfileSensitiveController],
      providers: [
        { provide: ProfileService, useValue: profileService },
        { provide: SensitiveProfileService, useValue: sensitiveService },
        { provide: RedisService, useFactory: () => createMockRedisService() },
        SlidingWindowService,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: { switchToHttp: () => { getRequest: () => unknown } }) => {
          (context.switchToHttp().getRequest() as { user: unknown }).user = { sub: VIEWER };
          return true;
        },
      })
      .compile();

    app = module.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      })
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    profileService.update.mockResolvedValue({ id: 'p1' });
    sensitiveService.set.mockResolvedValue({
      field: 'religion',
      value: 'AGNOSTIC',
      visible: false,
      consentedAt: new Date('2026-11-29T12:00:00Z'),
    });
    sensitiveService.withdraw.mockResolvedValue(undefined);
  });

  describe('GET /profiles/options', () => {
    it('serves the option lists and is NOT treated as a profile :id', async () => {
      const res = await app.inject({ method: 'GET', url: '/profiles/options' });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.version).toBe('2026-11-29');
      expect(body.enums.religion).toContain('PREFER_NOT_TO_SAY');
      expect(body.interests[0]).toEqual({ key: expect.any(String), category: expect.any(String) });
      expect(body.lookingFor).toHaveLength(12);
      expect(body.limits.heightCm).toEqual({ min: 100, max: 250 });
      expect(profileService.findPublicById).not.toHaveBeenCalled();
    });

    it('GET /profiles/:id still works and still validates the UUID', async () => {
      profileService.findPublicById.mockResolvedValue({ id: 'user-2' });

      const ok = await app.inject({ method: 'GET', url: `/profiles/${UUID}` });
      expect(ok.statusCode).toBe(200);
      expect(profileService.findPublicById).toHaveBeenCalledWith(VIEWER, UUID);

      const bad = await app.inject({ method: 'GET', url: '/profiles/not-a-uuid' });
      expect(bad.statusCode).toBe(400);
    });
  });

  describe('per-user rate limit on GET /profiles/:id', () => {
    const context = (sub: string) =>
      ({
        getHandler: () => ProfileController.prototype.getProfile,
        getClass: () => ProfileController,
        switchToHttp: () => ({
          getRequest: () => ({ user: { sub } }),
          getResponse: () => ({ header: jest.fn() }),
        }),
      }) as never;

    it('is a modest 100 views per 10 minutes per user, and the route is wired to it', async () => {
      expect(PROFILE_VIEW_RATE_LIMIT).toMatchObject({ limit: 100, ttl: 10 * 60 * 1000 });

      const guard = new UserThrottlerGuard(
        new Reflector(),
        new SlidingWindowService(createMockRedisService())
      );
      for (let i = 0; i < PROFILE_VIEW_RATE_LIMIT.limit; i++) {
        await expect(guard.canActivate(context('user-a'))).resolves.toBe(true);
      }
      // read from the real handler's metadata: the 101st view is throttled, another user is not
      await expect(guard.canActivate(context('user-a'))).rejects.toThrow(ThrottlerException);
      await expect(guard.canActivate(context('user-b'))).resolves.toBe(true);
    });

    it('only the profile view carries the limit, not GET /profiles/options', () => {
      const guardsOf = (handler: unknown) => Reflect.getMetadata('__guards__', handler as object);
      expect(guardsOf(ProfileController.prototype.getProfile)).toContain(UserThrottlerGuard);
      expect(guardsOf(ProfileController.prototype.getOptions)).toBeUndefined();
    });
  });

  describe('PATCH /profiles/me', () => {
    it('passes valid details to the service', async () => {
      const res = await app.inject({
        method: 'PATCH',
        url: '/profiles/me',
        payload: { heightCm: 180, interests: ['hiking'], languages: ['NL'], jobTitle: ' Chef ' },
      });

      expect(res.statusCode).toBe(200);
      expect(profileService.update).toHaveBeenCalledWith(
        VIEWER,
        expect.objectContaining({
          heightCm: 180,
          interests: ['hiking'],
          languages: ['nl'],
          jobTitle: 'Chef',
        })
      );
    });

    it.each(['religion', 'politics'])(
      'rejects %s with 400 (use the sensitive endpoint)',
      async (field) => {
        const res = await app.inject({
          method: 'PATCH',
          url: '/profiles/me',
          payload: { [field]: 'AGNOSTIC' },
        });

        expect(res.statusCode).toBe(400);
        expect(profileService.update).not.toHaveBeenCalled();
      }
    );

    it('rejects an invalid detail with 400', async () => {
      const res = await app.inject({
        method: 'PATCH',
        url: '/profiles/me',
        payload: { heightCm: 50 },
      });
      expect(res.statusCode).toBe(400);
    });
  });

  describe('PUT /profiles/me/sensitive/:field', () => {
    it('stores a value with consent', async () => {
      const res = await app.inject({
        method: 'PUT',
        url: '/profiles/me/sensitive/religion',
        payload: { consent: true, value: 'AGNOSTIC', visible: false },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({
        field: 'religion',
        value: 'AGNOSTIC',
        visible: false,
        consentedAt: '2026-11-29T12:00:00.000Z',
      });
      expect(sensitiveService.set).toHaveBeenCalledWith(
        VIEWER,
        'religion',
        expect.objectContaining({ consent: true, value: 'AGNOSTIC', visible: false })
      );
    });

    it.each([{ consent: false }, { consent: 'true' }, {}])(
      'is a 400 without literal consent:true (%p)',
      async (consentPart) => {
        const res = await app.inject({
          method: 'PUT',
          url: '/profiles/me/sensitive/politics',
          payload: { ...consentPart, value: 'LEFT' },
        });

        expect(res.statusCode).toBe(400);
        expect(sensitiveService.set).not.toHaveBeenCalled();
      }
    );

    it('is a 400 for a field other than religion or politics', async () => {
      const res = await app.inject({
        method: 'PUT',
        url: '/profiles/me/sensitive/starSign',
        payload: { consent: true, value: 'LEO' },
      });

      expect(res.statusCode).toBe(400);
      expect(sensitiveService.set).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /profiles/me/sensitive/:field', () => {
    it('answers 204 and withdraws', async () => {
      const res = await app.inject({ method: 'DELETE', url: '/profiles/me/sensitive/politics' });

      expect(res.statusCode).toBe(204);
      expect(sensitiveService.withdraw).toHaveBeenCalledWith(VIEWER, 'politics');
    });

    it('is a 400 for an unknown field', async () => {
      const res = await app.inject({ method: 'DELETE', url: '/profiles/me/sensitive/bio' });

      expect(res.statusCode).toBe(400);
      expect(sensitiveService.withdraw).not.toHaveBeenCalled();
    });
  });
});
