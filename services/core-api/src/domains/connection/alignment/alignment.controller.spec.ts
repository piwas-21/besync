/**
 * Alignment Controller - auth tests
 *
 * Boots a real Fastify app with the real JwtAuthGuard and the real JwtStrategy
 * (its Prisma and Redis dependencies mocked) to prove the scoring endpoints return 401 without a valid JWT,
 * while the informational endpoints stay public.
 */

import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { ConfigService } from '@nestjs/config';
import { PassportModule } from '@nestjs/passport';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { AlignmentController } from './alignment.controller';
import { AlignmentService } from './alignment.service';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';
import { JwtStrategy } from '../../identity/strategies/jwt.strategy';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { TokenBlacklistService } from '../../../common/redis/token-blacklist.service';

const SECRET = 'test-secret';

const activeUser = {
  id: 'user-1',
  email: 'user-1@example.com',
  accountStatus: 'ACTIVE',
  tokenVersion: 1,
  subscriptionTier: 'FREE',
  subscriptionExpires: null,
};

const mockPrisma = { user: { findUnique: jest.fn() } };
const mockBlacklist = {
  isBlacklisted: jest.fn(),
  isFamilyRevoked: jest.fn(),
};

const mockAlignmentService = {
  calculateAlignment: jest.fn().mockResolvedValue({ score: 1 }),
  getMutualAlignment: jest.fn().mockResolvedValue({ mutual: true }),
  getFactorsInfo: jest.fn().mockResolvedValue({ factors: [] }),
  checkHealth: jest.fn().mockResolvedValue({ status: 'ok', service: 'a' }),
};

describe('AlignmentController auth', () => {
  let app: NestFastifyApplication;
  let jwt: JwtService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({ secret: SECRET }),
      ],
      controllers: [AlignmentController],
      providers: [
        JwtStrategy,
        { provide: ConfigService, useValue: { getOrThrow: () => SECRET } },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: TokenBlacklistService, useValue: mockBlacklist },
        { provide: AlignmentService, useValue: mockAlignmentService },
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
    jwt = moduleRef.get(JwtService);
  });

  beforeEach(() => {
    mockPrisma.user.findUnique.mockResolvedValue(activeUser);
    mockBlacklist.isBlacklisted.mockResolvedValue(false);
    mockBlacklist.isFamilyRevoked.mockResolvedValue(false);
  });

  afterAll(async () => {
    await (app as INestApplication).close();
  });

  it.each(['/connection/alignment', '/connection/alignment/mutual'])(
    'POST %s without a token returns 401',
    async (url) => {
      const res = await app.inject({ method: 'POST', url, payload: {} });
      expect(res.statusCode).toBe(401);
    },
  );

  it('POST with an invalid token returns 401', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/connection/alignment',
      headers: { authorization: 'Bearer not-a-jwt' },
      payload: {},
    });
    expect(res.statusCode).toBe(401);
  });

  it('POST with a valid token passes the guard', async () => {
    const token = jwt.sign({ sub: 'user-1', jti: 'j1', tv: 1 });
    const res = await app.inject({
      method: 'POST',
      url: '/connection/alignment',
      headers: { authorization: `Bearer ${token}` },
      payload: {},
    });
    expect(res.statusCode).not.toBe(401);
  });

  it.each([
    ['a stale tokenVersion', () => jwt.sign({ sub: 'user-1', jti: 'j1', tv: 0 })],
    ['no tokenVersion claim', () => jwt.sign({ sub: 'user-1', jti: 'j1' })],
  ])('POST with %s returns 401 (real strategy checks revocation)', async (_name, sign) => {
    const res = await app.inject({
      method: 'POST',
      url: '/connection/alignment',
      headers: { authorization: `Bearer ${sign()}` },
      payload: {},
    });
    expect(res.statusCode).toBe(401);
  });

  it('POST with a blacklisted token returns 401', async () => {
    mockBlacklist.isBlacklisted.mockResolvedValue(true);
    const res = await app.inject({
      method: 'POST',
      url: '/connection/alignment',
      headers: { authorization: `Bearer ${jwt.sign({ sub: 'user-1', jti: 'j1', tv: 1 })}` },
      payload: {},
    });
    expect(res.statusCode).toBe(401);
  });

  it.each(['/connection/alignment/factors', '/connection/alignment/health'])(
    'GET %s stays public',
    async (url) => {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(200);
    },
  );

  it('registers JwtAuthGuard on both POST handlers', () => {
    for (const method of ['calculateAlignment', 'getMutualAlignment'] as const) {
      const guards = Reflect.getMetadata(
        GUARDS_METADATA,
        AlignmentController.prototype[method],
      );
      expect(guards).toContain(JwtAuthGuard);
    }
  });
});
