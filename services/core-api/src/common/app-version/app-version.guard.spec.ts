/**
 * Forced update over real HTTP (Fastify inject): the same prefix and versioning as main.ts, a
 * small controller per route family, the policy from AppVersionModule and the guard as APP_GUARD.
 */

import { Controller, Get, INestApplication, Post, VersioningType } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { AppVersionModule } from './app-version.module';
import { AppVersionGuard, isExemptPath } from './app-version.guard';

@Controller('users')
class UsersController {
  @Get('me')
  me() {
    return { ok: true };
  }
}

@Controller('health')
class HealthStubController {
  @Get()
  live() {
    return { status: 'healthy' };
  }

  @Get('ready')
  ready() {
    return { status: 'ready' };
  }
}

@Controller('webhooks')
class WebhooksStubController {
  @Post('revenuecat')
  revenuecat() {
    return { received: true };
  }
}

const ENV_KEYS = [
  'MIN_SUPPORTED_APP_VERSION',
  'MIN_SUPPORTED_APP_VERSION_IOS',
  'MIN_SUPPORTED_APP_VERSION_ANDROID',
] as const;

async function startApp(env: Partial<Record<(typeof ENV_KEYS)[number], string>>) {
  for (const key of ENV_KEYS) delete process.env[key];
  Object.assign(process.env, env);
  const moduleRef = await Test.createTestingModule({
    imports: [AppVersionModule],
    controllers: [UsersController, HealthStubController, WebhooksStubController],
    // as in AppModule (APP_GLOBAL_GUARDS): the module only provides the policy
    providers: [{ provide: APP_GUARD, useClass: AppVersionGuard }],
  }).compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

describe('AppVersionGuard (HTTP)', () => {
  const saved = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
  let app: INestApplication | undefined;

  const get = (url: string, headers: Record<string, string> = {}) =>
    (app as NestFastifyApplication).inject({ method: 'GET', url, headers });

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  afterAll(() => {
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  describe('with MIN_SUPPORTED_APP_VERSION=1.4.0', () => {
    beforeEach(async () => {
      app = await startApp({ MIN_SUPPORTED_APP_VERSION: '1.4.0' });
    });

    it('answers 426 with the contract body below the minimum', async () => {
      const res = await get('/api/v1/users/me', {
        'x-app-version': '1.3.9',
        'x-app-platform': 'ios',
      });
      expect(res.statusCode).toBe(426);
      expect(res.json()).toEqual({
        statusCode: 426,
        error: 'Upgrade Required',
        code: 'APP_UPDATE_REQUIRED',
        message: 'Please update BeSync to continue.',
        minVersion: '1.4.0',
      });
    });

    it('allows the minimum and a higher version (1.10.0 is above 1.4.0)', async () => {
      expect((await get('/api/v1/users/me', { 'x-app-version': '1.4.0' })).statusCode).toBe(200);
      expect((await get('/api/v1/users/me', { 'x-app-version': '1.10.0' })).statusCode).toBe(200);
    });

    it('allows a request without the header', async () => {
      expect((await get('/api/v1/users/me')).statusCode).toBe(200);
    });

    it.each(['garbage', '', '1.2.3.4', '1.x'])('allows an unparseable header (%j)', async (v) => {
      expect((await get('/api/v1/users/me', { 'x-app-version': v })).statusCode).toBe(200);
    });

    it('never blocks health probes or webhooks, whatever the version', async () => {
      const old = { 'x-app-version': '0.0.1', 'x-app-platform': 'android' };
      expect((await get('/api/v1/health', old)).statusCode).toBe(200);
      expect((await get('/api/v1/health/ready', old)).statusCode).toBe(200);
      const hook = await (app as NestFastifyApplication).inject({
        method: 'POST',
        url: '/api/v1/webhooks/revenuecat',
        headers: old,
      });
      expect(hook.statusCode).toBe(201);
    });
  });

  it('applies the per-platform override only to its platform', async () => {
    app = await startApp({
      MIN_SUPPORTED_APP_VERSION: '1.4.0',
      MIN_SUPPORTED_APP_VERSION_IOS: '1.6.0',
    });
    const ios = await get('/api/v1/users/me', {
      'x-app-version': '1.5.0',
      'x-app-platform': 'ios',
    });
    expect(ios.statusCode).toBe(426);
    expect(ios.json().minVersion).toBe('1.6.0');
    const android = await get('/api/v1/users/me', {
      'x-app-version': '1.5.0',
      'x-app-platform': 'android',
    });
    expect(android.statusCode).toBe(200);
  });

  it('enforces nothing when MIN_SUPPORTED_APP_VERSION is unset', async () => {
    app = await startApp({});
    const res = await get('/api/v1/users/me', {
      'x-app-version': '0.0.1',
      'x-app-platform': 'ios',
    });
    expect(res.statusCode).toBe(200);
  });
});

describe('isExemptPath', () => {
  it.each([
    '/api/v1/health',
    '/api/v1/health/ready',
    '/api/v1/health?x=1',
    '/api/v1/webhooks',
    '/api/v1/webhooks/revenuecat',
    '/API/V1/Webhooks/revenuecat',
  ])('exempts %s', (url) => {
    expect(isExemptPath(url)).toBe(true);
  });

  it.each(['/api/v1/users/me', '/api/v1/webhooksx', '/api/v2/health', '/health', undefined])(
    'does not exempt %s',
    (url) => {
      expect(isExemptPath(url)).toBe(false);
    }
  );
});
