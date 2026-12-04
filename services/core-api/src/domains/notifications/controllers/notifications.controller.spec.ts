/**
 * Notifications Controller - HTTP tests
 *
 * Real Fastify app, real JwtAuthGuard + ValidationPipe (same options as main.ts),
 * mocked NotificationSettingsService.
 */

import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { Injectable, ValidationPipe } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { NotificationsController } from './notifications.controller';
import { NotificationSettingsService } from '../services/notification-settings.service';

const SECRET = 'test-secret';
const ME = '11111111-1111-4111-8111-111111111111';
const TOKEN = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]';

@Injectable()
class TestJwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({ jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), secretOrKey: SECRET });
  }
  validate(payload: { sub: string }) {
    return { id: payload.sub, sub: payload.sub };
  }
}

const settings = {
  registerDevice: jest.fn(),
  removeDevice: jest.fn(),
  getPreferences: jest.fn(),
  updatePreferences: jest.fn(),
};

describe('NotificationsController', () => {
  let app: NestFastifyApplication;
  let headers: { authorization: string };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({ secret: SECRET }),
      ],
      controllers: [NotificationsController],
      providers: [TestJwtStrategy, { provide: NotificationSettingsService, useValue: settings }],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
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
    headers = { authorization: `Bearer ${moduleRef.get(JwtService).sign({ sub: ME })}` };
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => jest.resetAllMocks());

  it.each([
    ['POST', '/notifications/devices'],
    ['POST', '/notifications/devices/unregister'],
    ['DELETE', `/notifications/devices/${encodeURIComponent(TOKEN)}`],
    ['GET', '/notifications/preferences'],
    ['PATCH', '/notifications/preferences'],
  ])('%s %s without a JWT returns 401', async (method, url) => {
    const res = await app.inject({
      method: method as any,
      url,
      payload: {},
    });
    expect(res.statusCode).toBe(401);
  });

  describe('POST /notifications/devices', () => {
    it('registers the token for the caller (201)', async () => {
      settings.registerDevice.mockResolvedValue({ registered: true });

      const res = await app.inject({
        method: 'POST',
        url: '/notifications/devices',
        headers,
        payload: { token: TOKEN, platform: 'android' },
      });

      expect(res.statusCode).toBe(201);
      expect(res.json()).toEqual({ registered: true });
      expect(settings.registerDevice).toHaveBeenCalledWith(ME, {
        token: TOKEN,
        platform: 'android',
      });
    });

    it.each([
      ['a non-Expo token', { token: 'fcm-raw-token', platform: 'ios' }],
      ['a token with whitespace', { token: 'ExponentPushToken[a b]', platform: 'ios' }],
      ['an over-long token', { token: `ExponentPushToken[${'a'.repeat(300)}]`, platform: 'ios' }],
      ['an unknown platform', { token: TOKEN, platform: 'web' }],
      ['a missing platform', { token: TOKEN }],
      ['a missing token', { platform: 'ios' }],
      ['an unknown field', { token: TOKEN, platform: 'ios', userId: 'someone-else' }],
    ])('rejects %s with 400', async (_name, payload) => {
      const res = await app.inject({
        method: 'POST',
        url: '/notifications/devices',
        headers,
        payload,
      });

      expect(res.statusCode).toBe(400);
      expect(settings.registerDevice).not.toHaveBeenCalled();
    });
  });

  describe('POST /notifications/devices/unregister', () => {
    it("removes the caller's token from the body (204)", async () => {
      settings.removeDevice.mockResolvedValue(undefined);

      const res = await app.inject({
        method: 'POST',
        url: '/notifications/devices/unregister',
        headers,
        payload: { token: TOKEN },
      });

      expect(res.statusCode).toBe(204);
      expect(settings.removeDevice).toHaveBeenCalledWith(ME, TOKEN);
    });

    it("answers 204 for a token that is not the caller's and only ever passes the caller's id", async () => {
      // Ownership is enforced in the service (deleteMany where token AND userId): another
      // user's token is a silent no-op, the same 204 as before the route moved.
      settings.removeDevice.mockResolvedValue(undefined);
      const otherUsersToken = 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]';

      const res = await app.inject({
        method: 'POST',
        url: '/notifications/devices/unregister',
        headers,
        payload: { token: otherUsersToken },
      });

      expect(res.statusCode).toBe(204);
      expect(settings.removeDevice).toHaveBeenCalledTimes(1);
      expect(settings.removeDevice).toHaveBeenCalledWith(ME, otherUsersToken);
    });

    it('rejects a body that names another user (400)', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/notifications/devices/unregister',
        headers,
        payload: { token: TOKEN, userId: '22222222-2222-4222-8222-222222222222' },
      });

      expect(res.statusCode).toBe(400);
      expect(settings.removeDevice).not.toHaveBeenCalled();
    });

    it.each([
      ['a malformed token', { token: 'not-a-token' }],
      ['a missing token', {}],
      ['a non-string token', { token: 42 }],
      ['an over-long token', { token: `ExponentPushToken[${'a'.repeat(300)}]` }],
    ])('rejects %s with 400', async (_label, payload) => {
      const res = await app.inject({
        method: 'POST',
        url: '/notifications/devices/unregister',
        headers,
        payload,
      });

      expect(res.statusCode).toBe(400);
      expect(settings.removeDevice).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /notifications/devices/:token (deprecated alias for old app builds)', () => {
    it("removes the caller's token (204), decoding the URL, via the same service call", async () => {
      settings.removeDevice.mockResolvedValue(undefined);

      const res = await app.inject({
        method: 'DELETE',
        url: `/notifications/devices/${encodeURIComponent(TOKEN)}`,
        headers,
      });

      expect(res.statusCode).toBe(204);
      expect(settings.removeDevice).toHaveBeenCalledWith(ME, TOKEN);
    });

    it("is a 204 no-op for a token that is not the caller's (service scopes by user id)", async () => {
      settings.removeDevice.mockResolvedValue(undefined);
      const otherUsersToken = 'ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]';

      const res = await app.inject({
        method: 'DELETE',
        url: `/notifications/devices/${encodeURIComponent(otherUsersToken)}`,
        headers,
      });

      expect(res.statusCode).toBe(204);
      expect(settings.removeDevice).toHaveBeenCalledWith(ME, otherUsersToken);
    });

    it.each([
      ['a malformed token', 'not-a-token'],
      ['a token with the wrong prefix', encodeURIComponent('OtherPushToken[abc]')],
    ])('rejects %s with 400', async (_label, pathToken) => {
      const res = await app.inject({
        method: 'DELETE',
        url: `/notifications/devices/${pathToken}`,
        headers,
      });

      expect(res.statusCode).toBe(400);
      expect(settings.removeDevice).not.toHaveBeenCalled();
    });

    it('never reaches the service with a token past Fastify maxParamLength (414, so the 255 cap is unreachable here)', async () => {
      const res = await app.inject({
        method: 'DELETE',
        url: `/notifications/devices/${encodeURIComponent(`ExponentPushToken[${'a'.repeat(200)}]`)}`,
        headers,
      });

      expect(res.statusCode).toBe(414);
      expect(settings.removeDevice).not.toHaveBeenCalled();
    });

    it('does not shadow POST devices/unregister (different method)', async () => {
      settings.removeDevice.mockResolvedValue(undefined);

      const res = await app.inject({
        method: 'POST',
        url: '/notifications/devices/unregister',
        headers,
        payload: { token: TOKEN },
      });

      expect(res.statusCode).toBe(204);
    });
  });

  describe('GET /notifications/preferences', () => {
    it("returns the caller's preferences", async () => {
      settings.getPreferences.mockResolvedValue({ newMatch: true, newMessage: false });

      const res = await app.inject({ method: 'GET', url: '/notifications/preferences', headers });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ newMatch: true, newMessage: false });
      expect(settings.getPreferences).toHaveBeenCalledWith(ME);
    });
  });

  describe('PATCH /notifications/preferences', () => {
    it('updates the supplied fields', async () => {
      settings.updatePreferences.mockResolvedValue({ newMatch: false, newMessage: true });

      const res = await app.inject({
        method: 'PATCH',
        url: '/notifications/preferences',
        headers,
        payload: { newMatch: false },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ newMatch: false, newMessage: true });
      expect(settings.updatePreferences).toHaveBeenCalledWith(ME, { newMatch: false });
    });

    it.each([
      ['a non-boolean value', { newMatch: 'maybe' }],
      ['the string "false" (implicit conversion would make it true)', { newMessage: 'false' }],
      ['an unknown field', { marketing: true }],
    ])('rejects %s with 400', async (_name, payload) => {
      const res = await app.inject({
        method: 'PATCH',
        url: '/notifications/preferences',
        headers,
        payload,
      });

      expect(res.statusCode).toBe(400);
      expect(settings.updatePreferences).not.toHaveBeenCalled();
    });
  });
});
