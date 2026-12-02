/**
 * Safety Controller - HTTP tests
 *
 * Real Fastify app, real JwtAuthGuard + AdminGuard + ValidationPipe,
 * mocked SafetyService.
 */

import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { BadRequestException, Injectable, NotFoundException, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { SafetyController } from './safety.controller';
import { SafetyService } from '../services/safety.service';
import { ThrottlerModule } from '@nestjs/throttler';
import { AdminGuard } from '../guards/admin.guard';
import { UserThrottlerGuard } from '../guards/user-throttler.guard';
import { RedisService } from '../../../common/redis/redis.service';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';
import { createMockRedisService } from '../../../common/redis/testing/mock-redis';

const SECRET = 'test-secret';
const ME = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const ADMIN = '33333333-3333-4333-8333-333333333333';

@Injectable()
class TestJwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: SECRET,
    });
  }
  validate(payload: { sub: string }) {
    return { id: payload.sub, sub: payload.sub };
  }
}

const service = {
  blockUser: jest.fn(),
  unblockUser: jest.fn().mockResolvedValue(undefined),
  listBlocks: jest.fn().mockResolvedValue([]),
  createReport: jest.fn(),
  listMyReports: jest.fn().mockResolvedValue({ data: [], meta: { total: 0, page: 1, limit: 20 } }),
  listReports: jest.fn().mockResolvedValue({ data: [], meta: { total: 0, page: 1, limit: 20 } }),
  updateReport: jest.fn().mockResolvedValue({ id: 'r' }),
};

async function buildApp(adminIds: string | undefined) {
  const moduleRef = await Test.createTestingModule({
    imports: [
      PassportModule.register({ defaultStrategy: 'jwt' }),
      JwtModule.register({ secret: SECRET }),
      ThrottlerModule.forRoot([{ ttl: 1000, limit: 10000 }]),
    ],
    controllers: [SafetyController],
    providers: [
      TestJwtStrategy,
      AdminGuard,
      UserThrottlerGuard,
      { provide: RedisService, useFactory: () => createMockRedisService() },
      SlidingWindowService,
      { provide: SafetyService, useValue: service },
      { provide: ConfigService, useValue: { get: () => adminIds } },
    ],
  }).compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })
  );
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  const jwt = moduleRef.get(JwtService);
  const auth = (id: string) => ({ authorization: `Bearer ${jwt.sign({ sub: id })}` });
  return { app, auth };
}

describe('SafetyController', () => {
  let app: NestFastifyApplication;
  let auth: (id: string) => { authorization: string };

  beforeAll(async () => {
    ({ app, auth } = await buildApp(`${ADMIN}, other-admin`));
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['POST', '/safety/blocks'],
    ['GET', '/safety/blocks'],
    ['POST', '/safety/reports'],
    ['GET', '/safety/reports/mine'],
    ['GET', '/safety/admin/reports'],
  ])('%s %s without JWT returns 401', async (method, url) => {
    const res = await app.inject({
      method: method as any,
      url,
      payload: method === 'POST' ? {} : undefined,
    });
    expect(res.statusCode).toBe(401);
  });

  it('POST /safety/blocks returns 201 with the block shape', async () => {
    service.blockUser.mockResolvedValue({ id: 'b1', blockedUserId: OTHER, createdAt: new Date() });
    const res = await app.inject({
      method: 'POST',
      url: '/safety/blocks',
      headers: auth(ME),
      payload: { blockedUserId: OTHER },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ id: 'b1', blockedUserId: OTHER });
    expect(service.blockUser).toHaveBeenCalledWith(ME, { blockedUserId: OTHER });
  });

  it('POST /safety/blocks validates the body (400)', async () => {
    const bad = [
      { blockedUserId: 'not-a-uuid' },
      { blockedUserId: OTHER, reason: 'x'.repeat(501) },
      { blockedUserId: OTHER, extra: 1 },
    ];
    for (const payload of bad) {
      const res = await app.inject({
        method: 'POST',
        url: '/safety/blocks',
        headers: auth(ME),
        payload,
      });
      expect(res.statusCode).toBe(400);
    }
    expect(service.blockUser).not.toHaveBeenCalled();
  });

  it('GET /safety/blocks passes the optional limit and rejects invalid ones (400)', async () => {
    const ok = await app.inject({
      method: 'GET',
      url: '/safety/blocks?limit=30',
      headers: auth(ME),
    });
    expect(ok.statusCode).toBe(200);
    expect(service.listBlocks).toHaveBeenCalledWith(ME, 30);

    await app.inject({ method: 'GET', url: '/safety/blocks', headers: auth(ME) });
    expect(service.listBlocks).toHaveBeenLastCalledWith(ME, undefined);

    service.listBlocks.mockClear();
    for (const query of ['limit=0', 'limit=201', 'limit=x', 'foo=1']) {
      const res = await app.inject({
        method: 'GET',
        url: `/safety/blocks?${query}`,
        headers: auth(ME),
      });
      expect(res.statusCode).toBe(400);
    }
    expect(service.listBlocks).not.toHaveBeenCalled();
  });

  it('DELETE /safety/blocks/:id returns 204', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: `/safety/blocks/${OTHER}`,
      headers: auth(ME),
    });
    expect(res.statusCode).toBe(204);
    expect(service.unblockUser).toHaveBeenCalledWith(ME, OTHER);
  });

  it('POST /safety/reports returns 201 and validates reason/description', async () => {
    service.createReport.mockResolvedValue({ id: 'r1', status: 'PENDING' });
    const ok = await app.inject({
      method: 'POST',
      url: '/safety/reports',
      headers: auth(ME),
      payload: { reportedUserId: OTHER, reason: 'SCAM', description: 'x' },
    });
    expect(ok.statusCode).toBe(201);
    expect(ok.json()).toEqual({ id: 'r1', status: 'PENDING' });

    for (const payload of [
      { reportedUserId: OTHER, reason: 'NOPE' },
      { reportedUserId: OTHER, reason: 'SPAM', description: 'x'.repeat(1001) },
    ]) {
      const res = await app.inject({
        method: 'POST',
        url: '/safety/reports',
        headers: auth(ME),
        payload,
      });
      expect(res.statusCode).toBe(400);
    }
  });

  it('admin routes return 403 for a non-admin user', async () => {
    const list = await app.inject({
      method: 'GET',
      url: '/safety/admin/reports',
      headers: auth(ME),
    });
    const patch = await app.inject({
      method: 'PATCH',
      url: `/safety/admin/reports/${OTHER}`,
      headers: auth(ME),
      payload: { status: 'RESOLVED' },
    });
    expect(list.statusCode).toBe(403);
    expect(patch.statusCode).toBe(403);
    expect(service.listReports).not.toHaveBeenCalled();
    expect(service.updateReport).not.toHaveBeenCalled();
  });

  it('admin can list (with query parsing) and review reports', async () => {
    const list = await app.inject({
      method: 'GET',
      url: '/safety/admin/reports?status=PENDING&page=2&limit=5',
      headers: auth(ADMIN),
    });
    expect(list.statusCode).toBe(200);
    expect(service.listReports).toHaveBeenCalledWith({ status: 'PENDING', page: 2, limit: 5 });

    const patch = await app.inject({
      method: 'PATCH',
      url: `/safety/admin/reports/${OTHER}`,
      headers: auth(ADMIN),
      payload: { status: 'RESOLVED', action: 'BAN' },
    });
    expect(patch.statusCode).toBe(200);
    expect(service.updateReport).toHaveBeenCalledWith(ADMIN, OTHER, {
      status: 'RESOLVED',
      action: 'BAN',
    });

    const bad = await app.inject({
      method: 'PATCH',
      url: `/safety/admin/reports/${OTHER}`,
      headers: auth(ADMIN),
      payload: { status: 'PENDING' },
    });
    expect(bad.statusCode).toBe(400);
  });
});

describe('AdminGuard without ADMIN_USER_IDS', () => {
  it.each([undefined, '', ' , '])('nobody is admin when env is %j', async (value) => {
    const { app, auth } = await buildApp(value);
    const res = await app.inject({
      method: 'GET',
      url: '/safety/admin/reports',
      headers: auth(ADMIN),
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });
});

describe('POST /safety/reports per-user throttle', () => {
  it('returns 429 on the 11th report from the same user; another user is unaffected', async () => {
    const { app, auth } = await buildApp(undefined);
    service.createReport.mockResolvedValue({ id: 'r1', status: 'PENDING' });
    const send = (id: string) =>
      app.inject({
        method: 'POST',
        url: '/safety/reports',
        headers: auth(id),
        payload: { reportedUserId: OTHER, reason: 'SPAM' },
      });

    for (let i = 0; i < 10; i++) {
      expect((await send(ME)).statusCode).toBe(201);
    }
    expect((await send(ME)).statusCode).toBe(429);
    // Same IP, different user: not throttled
    expect((await send(ADMIN)).statusCode).toBe(201);
    await app.close();
  });
});

describe('POST /safety/reports quota is not spent on client errors', () => {
  const send = (
    app: NestFastifyApplication,
    headers: { authorization: string },
    payload: Record<string, unknown>
  ) => app.inject({ method: 'POST', url: '/safety/reports', headers, payload });

  it('400 (validation) and 404 (unknown user) do not count towards the 10/hour limit', async () => {
    const { app, auth } = await buildApp(undefined);
    const headers = auth(ME);

    // 16 failing requests: more than the limit, yet none is throttled
    for (let i = 0; i < 8; i++) {
      const res = await send(app, headers, { reportedUserId: OTHER, reason: 'NOPE' });
      expect(res.statusCode).toBe(400);
    }
    service.createReport.mockRejectedValue(new NotFoundException('User not found'));
    for (let i = 0; i < 8; i++) {
      const res = await send(app, headers, { reportedUserId: OTHER, reason: 'SPAM' });
      expect(res.statusCode).toBe(404);
    }

    // the full quota of 10 valid reports is still there
    service.createReport.mockResolvedValue({ id: 'r1', status: 'PENDING' });
    for (let i = 0; i < 10; i++) {
      const res = await send(app, headers, { reportedUserId: OTHER, reason: 'SPAM' });
      expect(res.statusCode).toBe(201);
    }
    const eleventh = await send(app, headers, { reportedUserId: OTHER, reason: 'SPAM' });
    expect(eleventh.statusCode).toBe(429);
    await app.close();
  });

  it('a 400 raised by the service (self-report) is refunded too', async () => {
    const { app, auth } = await buildApp(undefined);
    service.createReport.mockRejectedValue(new BadRequestException('You cannot report yourself'));
    for (let i = 0; i < 12; i++) {
      const res = await send(app, auth(ME), { reportedUserId: ME, reason: 'SPAM' });
      expect(res.statusCode).toBe(400);
    }
    await app.close();
  });

  it('other failures (500) keep counting', async () => {
    const { app, auth } = await buildApp(undefined);
    service.createReport.mockRejectedValue(new Error('boom'));
    for (let i = 0; i < 10; i++) {
      const res = await send(app, auth(ME), { reportedUserId: OTHER, reason: 'SPAM' });
      expect(res.statusCode).toBe(500);
    }
    const res = await send(app, auth(ME), { reportedUserId: OTHER, reason: 'SPAM' });
    expect(res.statusCode).toBe(429);
    await app.close();
  });

  it('a throttled response carries Retry-After', async () => {
    const { app, auth } = await buildApp(undefined);
    service.createReport.mockResolvedValue({ id: 'r1', status: 'PENDING' });
    for (let i = 0; i < 10; i++) {
      await send(app, auth(ME), { reportedUserId: OTHER, reason: 'SPAM' });
    }
    const res = await send(app, auth(ME), { reportedUserId: OTHER, reason: 'SPAM' });
    expect(res.statusCode).toBe(429);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    await app.close();
  });
});

describe('SafetyController GET /safety/reports/mine', () => {
  let app: NestFastifyApplication;
  let auth: (id: string) => { authorization: string };

  beforeAll(async () => {
    ({ app, auth } = await buildApp(undefined));
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => jest.clearAllMocks());

  it('scopes to the JWT user and passes paging', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/safety/reports/mine?page=2&limit=10',
      headers: auth(ME),
    });
    expect(res.statusCode).toBe(200);
    expect(service.listMyReports).toHaveBeenCalledWith(ME, { page: 2, limit: 10 });
  });

  it.each(['limit=0', 'limit=51', 'page=0', 'limit=x'])('rejects bad paging %s', async (q) => {
    const res = await app.inject({
      method: 'GET',
      url: `/safety/reports/mine?${q}`,
      headers: auth(ME),
    });
    expect(res.statusCode).toBe(400);
    expect(service.listMyReports).not.toHaveBeenCalled();
  });

  it('refuses a reporterId query, so another user cannot be asked for', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/safety/reports/mine?reporterId=${OTHER}`,
      headers: auth(ME),
    });
    expect(res.statusCode).toBe(400);
    expect(service.listMyReports).not.toHaveBeenCalled();
  });
});
