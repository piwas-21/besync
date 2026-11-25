/**
 * Alignment Controller - auth tests
 *
 * Boots a real Fastify app with the real JwtAuthGuard and a passport-jwt
 * strategy to prove the scoring endpoints return 401 without a valid JWT,
 * while the informational endpoints stay public.
 */

import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { Injectable, INestApplication } from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { PassportModule, PassportStrategy } from '@nestjs/passport';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AlignmentController } from './alignment.controller';
import { AlignmentService } from './alignment.service';
import { JwtAuthGuard } from '../../identity/guards/jwt-auth.guard';

const SECRET = 'test-secret';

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
        TestJwtStrategy,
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
    const token = jwt.sign({ sub: 'user-1' });
    const res = await app.inject({
      method: 'POST',
      url: '/connection/alignment',
      headers: { authorization: `Bearer ${token}` },
      payload: {},
    });
    expect(res.statusCode).not.toBe(401);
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
