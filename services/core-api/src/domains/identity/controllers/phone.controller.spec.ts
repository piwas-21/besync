/**
 * Phone Controller - HTTP tests
 *
 * Real Fastify app, real JwtAuthGuard + UserThrottlerGuard + ValidationPipe,
 * mocked PhoneService.
 */

import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import {
  BadGatewayException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  ValidationPipe,
} from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PhoneController } from './phone.controller';
import { PhoneService } from '../services/phone.service';
import { RedisService } from '../../../common/redis/redis.service';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import { createMockRedisService, MockRedisClient } from '../../../common/redis/testing/mock-redis';

// The quota tests fire up to ~15 requests each through real Lua scripts on a mock Redis; unloaded
// that is well under a second, but with several jest runs at once it can pass the default 5 s (T-095).
jest.setTimeout(30_000);

const SECRET = 'test-secret';
const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const PHONE = '+31612345678';
const OTHER_PHONE = '+31687654321';

@Injectable()
class TestJwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({ jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), secretOrKey: SECRET });
  }
  validate(payload: { sub: string }) {
    return { id: payload.sub, sub: payload.sub };
  }
}

const service = {
  requestOtp: jest.fn(),
  confirmOtp: jest.fn(),
  getVerificationStatusFor: jest.fn(),
};

async function buildApp() {
  const moduleRef = await Test.createTestingModule({
    imports: [
      PassportModule.register({ defaultStrategy: 'jwt' }),
      JwtModule.register({ secret: SECRET }),
    ],
    controllers: [PhoneController],
    providers: [
      TestJwtStrategy,
      { provide: PhoneService, useValue: service },
      // real Lua scripts on an in-memory Redis, flushed before each test
      { provide: RedisService, useFactory: () => createMockRedisService() },
      SlidingWindowService,
    ],
  }).compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })
  );
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  const jwt = moduleRef.get(JwtService);
  const flushRedis = () =>
    (moduleRef.get(RedisService).getClient() as unknown as MockRedisClient).flushall();
  const auth = (id: string) => ({ authorization: `Bearer ${jwt.sign({ sub: id })}` });
  const sendOtp = (id: string, payload: Record<string, unknown>) =>
    app.inject({ method: 'POST', url: '/phone/send-otp', headers: auth(id), payload });
  return { app, auth, sendOtp, flushRedis };
}

describe('PhoneController', () => {
  // One Nest app for the whole file (building one per test timed out under parallel load, T-095);
  // the only per-test state is the in-memory Redis dataset, flushed before each test.
  let harness: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    harness = await buildApp();
  });
  afterAll(async () => {
    await harness?.app.close();
  });
  beforeEach(async () => {
    await harness.flushRedis();
    Object.values(service).forEach((fn) => fn.mockReset());
    service.requestOtp.mockResolvedValue({ id: 'vid-1', status: 'sent', channel: 'sms' });
  });

  describe('authentication', () => {
    it.each([
      ['POST', '/phone/send-otp', { phoneNumber: PHONE }],
      ['POST', '/phone/verify', { verificationId: 'vid-1', code: '123456' }],
      ['GET', '/phone/status/vid-1', undefined],
    ])('%s %s without a JWT returns 401 and reaches no service', async (method, url, payload) => {
      const { app } = harness;

      const res = await app.inject({ method: method as any, url, payload });

      expect(res.statusCode).toBe(401);
      expect(service.requestOtp).not.toHaveBeenCalled();
      expect(service.confirmOtp).not.toHaveBeenCalled();
      expect(service.getVerificationStatusFor).not.toHaveBeenCalled();
    });
  });

  describe('POST /phone/send-otp', () => {
    it('binds the code to the logged-in user', async () => {
      const { sendOtp } = harness;

      const res = await sendOtp(ME, { phoneNumber: PHONE, channel: 'whatsapp' });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ id: 'vid-1', status: 'sent', channel: 'sms' });
      expect(service.requestOtp).toHaveBeenCalledWith(ME, PHONE, 'whatsapp');
    });

    it('allows 3 codes per 10 minutes per user, the 4th is 429', async () => {
      const { sendOtp } = harness;

      for (const phone of [PHONE, '+31611111111', '+31622222222']) {
        expect((await sendOtp(ME, { phoneNumber: phone })).statusCode).toBe(200);
      }
      const res = await sendOtp(ME, { phoneNumber: '+31633333333' });

      expect(res.statusCode).toBe(429);
      expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
      expect(service.requestOtp).toHaveBeenCalledTimes(3);
      // another user is unaffected
      expect((await sendOtp(OTHER, { phoneNumber: '+31644444444' })).statusCode).toBe(200);
    });

    it('one account hammering a victim number cannot lock it out for everyone else', async () => {
      const { sendOtp } = harness;

      for (let i = 0; i < 3; i++) {
        expect((await sendOtp(ME, { phoneNumber: PHONE })).statusCode).toBe(200);
      }
      // the attacker is stopped ...
      expect((await sendOtp(ME, { phoneNumber: PHONE })).statusCode).toBe(429);
      // ... while the number's owner can still get a code
      expect((await sendOtp(OTHER, { phoneNumber: PHONE })).statusCode).toBe(200);
    });

    it('a higher per-number ceiling (10 / 10 min) still stops a spread-out flood', async () => {
      const { app, auth } = harness;
      const users = Array.from({ length: 4 }, (_, i) => `${i}0000000-0000-4000-8000-000000000000`);
      const send = (id: string) =>
        app.inject({
          method: 'POST',
          url: '/phone/send-otp',
          headers: auth(id),
          payload: { phoneNumber: PHONE },
        });

      // 3 accounts x 3 codes = 9, plus 1 from a 4th = 10 allowed
      for (const id of users.slice(0, 3)) {
        for (let i = 0; i < 3; i++) expect((await send(id)).statusCode).toBe(200);
      }
      expect((await send(users[3]!)).statusCode).toBe(200);
      // the 11th code to this number is refused ...
      const refused = await send(users[3]!);
      expect(refused.statusCode).toBe(429);
      expect(service.requestOtp).toHaveBeenCalledTimes(10);
      // ... other numbers are unaffected
      const other = await app.inject({
        method: 'POST',
        url: '/phone/send-otp',
        headers: auth(users[3]!),
        payload: { phoneNumber: OTHER_PHONE },
      });
      expect(other.statusCode).toBe(200);
    });

    it('a provider outage (503) does not use up the user quota nor the number quota', async () => {
      const { sendOtp } = harness;
      service.requestOtp.mockRejectedValue(new ServiceUnavailableException('provider down'));

      for (let i = 0; i < 6; i++) {
        expect((await sendOtp(ME, { phoneNumber: PHONE })).statusCode).toBe(503);
      }
      service.requestOtp.mockResolvedValue({ id: 'vid-1', status: 'sent', channel: 'sms' });

      // the full 3 codes to the same number are still available
      for (let i = 0; i < 3; i++) {
        expect((await sendOtp(ME, { phoneNumber: PHONE })).statusCode).toBe(200);
      }
      expect((await sendOtp(ME, { phoneNumber: PHONE })).statusCode).toBe(429);
    });

    it('an ambiguous provider failure (502, e.g. timeout) does not refund user or number quota', async () => {
      const { sendOtp } = harness;
      service.requestOtp.mockRejectedValue(new BadGatewayException('maybe sent'));

      for (let i = 0; i < 3; i++) {
        expect((await sendOtp(ME, { phoneNumber: PHONE })).statusCode).toBe(502);
      }
      expect((await sendOtp(ME, { phoneNumber: PHONE })).statusCode).toBe(429);
    });

    it('other failures (500) still count', async () => {
      const { sendOtp } = harness;
      service.requestOtp.mockRejectedValue(new Error('boom'));

      for (let i = 0; i < 3; i++) {
        expect((await sendOtp(ME, { phoneNumber: PHONE })).statusCode).toBe(500);
      }
      expect((await sendOtp(ME, { phoneNumber: PHONE })).statusCode).toBe(429);
    });

    it('a request refused by the per-number ceiling (429) does not use up the user quota', async () => {
      const { app, auth } = harness;
      const send = (id: string, phoneNumber: string) =>
        app.inject({
          method: 'POST',
          url: '/phone/send-otp',
          headers: auth(id),
          payload: { phoneNumber },
        });
      const users = Array.from({ length: 4 }, (_, i) => `${i}0000000-0000-4000-8000-000000000000`);
      for (const id of users.slice(0, 3)) {
        for (let i = 0; i < 3; i++) await send(id, PHONE);
      }
      expect((await send(users[3]!, PHONE)).statusCode).toBe(200); // 10th code: ceiling reached

      // five refused attempts at the saturated number ...
      for (let i = 0; i < 5; i++) {
        expect((await send(users[3]!, PHONE)).statusCode).toBe(429);
      }
      // ... leave the user's own quota (3 / 10 min, 1 used) with 2 codes for other numbers
      expect((await send(users[3]!, OTHER_PHONE)).statusCode).toBe(200);
      expect((await send(users[3]!, '+31699999999')).statusCode).toBe(200);
      expect((await send(users[3]!, '+31688888888')).statusCode).toBe(429);
    });

    it('invalid numbers (400) do not use up the quota', async () => {
      const { sendOtp } = harness;

      for (let i = 0; i < 6; i++) {
        expect((await sendOtp(ME, { phoneNumber: 'not-a-number' })).statusCode).toBe(400);
      }
      for (const phone of [PHONE, '+31611111111', '+31622222222']) {
        expect((await sendOtp(ME, { phoneNumber: phone })).statusCode).toBe(200);
      }
    });
  });

  describe('POST /phone/verify', () => {
    it('confirms for the logged-in user and returns the provider result', async () => {
      const { app, auth } = harness;
      service.confirmOtp.mockResolvedValue({ success: true, status: 'verified' });

      const res = await app.inject({
        method: 'POST',
        url: '/phone/verify',
        headers: auth(ME),
        payload: { verificationId: 'vid-1', code: '123456' },
      });

      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ success: true, status: 'verified' });
      expect(service.confirmOtp).toHaveBeenCalledWith(ME, 'vid-1', '123456');
    });

    it('answers 409 when the number belongs to another account', async () => {
      const { app, auth } = harness;
      service.confirmOtp.mockRejectedValue(
        new ConflictException('This phone number is already in use')
      );

      const res = await app.inject({
        method: 'POST',
        url: '/phone/verify',
        headers: auth(ME),
        payload: { verificationId: 'vid-1', code: '123456' },
      });

      expect(res.statusCode).toBe(409);
    });

    it('allows 10 checks per 10 minutes per user, the 11th is 429 (failures count too)', async () => {
      const { app, auth } = harness;
      service.confirmOtp.mockResolvedValue({ success: false, status: 'failed', error: 'Invalid' });
      const verify = (id: string, payload: Record<string, unknown>) =>
        app.inject({ method: 'POST', url: '/phone/verify', headers: auth(id), payload });

      // malformed codes are 400s but still use the quota (no refund on this route)
      for (let i = 0; i < 5; i++) {
        expect((await verify(ME, { verificationId: 'vid-1', code: 'x' })).statusCode).toBe(400);
      }
      for (let i = 0; i < 5; i++) {
        expect((await verify(ME, { verificationId: 'vid-1', code: '123456' })).statusCode).toBe(
          200
        );
      }
      const res = await verify(ME, { verificationId: 'vid-1', code: '123456' });

      expect(res.statusCode).toBe(429);
      expect(service.confirmOtp).toHaveBeenCalledTimes(5);
      // another user is unaffected
      expect((await verify(OTHER, { verificationId: 'vid-2', code: '123456' })).statusCode).toBe(
        200
      );
    });

    it('validates the code format (400)', async () => {
      const { app, auth } = harness;

      const res = await app.inject({
        method: 'POST',
        url: '/phone/verify',
        headers: auth(ME),
        payload: { verificationId: 'vid-1', code: '12' },
      });

      expect(res.statusCode).toBe(400);
      expect(service.confirmOtp).not.toHaveBeenCalled();
    });
  });

  describe('GET /phone/status/:id', () => {
    it('is scoped to the logged-in user', async () => {
      const { app, auth } = harness;
      service.getVerificationStatusFor.mockResolvedValue({ id: 'vid-1', status: 'sent' });

      const res = await app.inject({
        method: 'GET',
        url: '/phone/status/vid-1',
        headers: auth(ME),
      });

      expect(res.statusCode).toBe(200);
      expect(service.getVerificationStatusFor).toHaveBeenCalledWith(ME, 'vid-1');
    });
  });
});
