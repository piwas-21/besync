/**
 * Global guard order over real HTTP (Fastify inject): the forced-update check must run before the
 * rate limiter, so an outdated build gets 426 even when its throttle bucket is already exhausted.
 */

import { Controller, Get, Module } from '@nestjs/common';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppVersionModule } from './common/app-version/app-version.module';
import { APP_GLOBAL_GUARDS } from './app.guards';

@Controller('users')
class UsersController {
  @Get('me')
  me() {
    return { ok: true };
  }
}

/** Mirrors AppModule: the guards come from the shared list, the policy from AppVersionModule. */
@Module({
  imports: [ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 1 }] }), AppVersionModule],
  controllers: [UsersController],
  providers: [...APP_GLOBAL_GUARDS],
})
class GuardOrderTestModule {}

async function startApp(): Promise<NestFastifyApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [GuardOrderTestModule] }).compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

describe('global guard order', () => {
  const saved = process.env.MIN_SUPPORTED_APP_VERSION;
  let app: NestFastifyApplication;

  beforeAll(async () => {
    process.env.MIN_SUPPORTED_APP_VERSION = '1.4.0';
    app = await startApp();
  });

  afterAll(async () => {
    await app.close();
    if (saved === undefined) delete process.env.MIN_SUPPORTED_APP_VERSION;
    else process.env.MIN_SUPPORTED_APP_VERSION = saved;
  });

  const get = (headers: Record<string, string> = {}) =>
    app.inject({ method: 'GET', url: '/users/me', headers });

  it('answers 426 to a below-minimum build even when the throttle bucket is exhausted', async () => {
    expect((await get({ 'x-app-version': '1.4.0' })).statusCode).toBe(200);
    // the bucket (limit 1 per minute) is now used up: a current build is throttled
    expect((await get({ 'x-app-version': '1.4.0' })).statusCode).toBe(429);

    const outdated = await get({ 'x-app-version': '1.3.9', 'x-app-platform': 'ios' });
    expect(outdated.statusCode).toBe(426);
    expect(outdated.json()).toMatchObject({ code: 'APP_UPDATE_REQUIRED', minVersion: '1.4.0' });
  });

  it('keeps the version guard first in the shared list', () => {
    const order = APP_GLOBAL_GUARDS.map((provider) => provider.useClass.name);
    expect(order).toEqual(['AppVersionGuard', 'ThrottlerGuard']);
  });
});
