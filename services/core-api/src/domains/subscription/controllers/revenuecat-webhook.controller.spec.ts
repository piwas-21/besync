/**
 * RevenueCatWebhookController - HTTP level: auth guard, throttling exemption, body handling.
 */

import { ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { RevenueCatWebhookController } from './revenuecat-webhook.controller';
import { RevenueCatWebhookGuard } from '../guards/revenuecat-webhook.guard';
import { RevenueCatWebhookService } from '../services/revenuecat-webhook.service';

const SECRET = 'whsec_http_test';

describe('RevenueCatWebhookController (HTTP)', () => {
  let app: NestFastifyApplication;
  const handle = jest.fn();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      // A global throttler of 1 request per minute: the webhook must be exempt.
      imports: [ThrottlerModule.forRoot([{ ttl: 60000, limit: 1 }])],
      controllers: [RevenueCatWebhookController],
      providers: [
        RevenueCatWebhookGuard,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => (key === 'REVENUECAT_WEBHOOK_AUTH' ? SECRET : undefined),
          },
        },
        { provide: RevenueCatWebhookService, useValue: { handle } },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    // Same pipe as main.ts: unknown properties must not break the webhook.
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    handle.mockReset();
    handle.mockResolvedValue({ status: 'processed' });
  });

  const post = (
    headers: Record<string, string>,
    payload: unknown = { api_version: '1.0', event: { id: 'e', type: 'TEST', extra: 1 } }
  ) =>
    app.inject({ method: 'POST', url: '/webhooks/revenuecat', headers, payload: payload as any });

  it('401 without an Authorization header, service not called', async () => {
    const res = await post({});
    expect(res.statusCode).toBe(401);
    expect(handle).not.toHaveBeenCalled();
  });

  it('401 with a wrong secret', async () => {
    const res = await post({ authorization: 'wrong' });
    expect(res.statusCode).toBe(401);
    expect(handle).not.toHaveBeenCalled();
  });

  it('200 with the shared secret, body (with unknown fields) reaches the service untouched', async () => {
    const res = await post({ authorization: SECRET });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'processed' });
    expect(handle).toHaveBeenCalledWith({
      api_version: '1.0',
      event: { id: 'e', type: 'TEST', extra: 1 },
    });
  });

  it('is exempt from throttling (many requests in a row all succeed)', async () => {
    const results = [];
    for (let i = 0; i < 5; i += 1) {
      results.push((await post({ authorization: SECRET })).statusCode);
    }
    expect(results).toEqual([200, 200, 200, 200, 200]);
  });
});
