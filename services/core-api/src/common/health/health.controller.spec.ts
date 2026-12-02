import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from './health.controller';
import { HealthService, READINESS_CHECK_TIMEOUT_MS } from './health.service';

type Fakes = {
  queryRaw: jest.Mock;
  redis: { isConnected: jest.Mock; getClient: jest.Mock };
  ping: jest.Mock;
};

function build(): { service: HealthService; fakes: Fakes } {
  const ping = jest.fn().mockResolvedValue('PONG');
  const fakes: Fakes = {
    queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    redis: {
      isConnected: jest.fn().mockReturnValue(true),
      getClient: jest.fn().mockReturnValue({ ping }),
    },
    ping,
  };
  const prisma = {
    $transaction: jest.fn((work: (tx: unknown) => Promise<unknown>) =>
      work({ $queryRaw: fakes.queryRaw })
    ),
  };
  const service = new HealthService(prisma as never, fakes.redis as never);
  return { service, fakes };
}

describe('HealthService.checkReadiness', () => {
  const originalRedisUrl = process.env.REDIS_URL;
  afterEach(() => {
    if (originalRedisUrl === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = originalRedisUrl;
    jest.useRealTimers();
  });

  it('is ready when postgres answers and redis answers PING', async () => {
    process.env.REDIS_URL = 'redis://127.0.0.1:6379';
    const { service, fakes } = build();
    await expect(service.checkReadiness()).resolves.toEqual({
      status: 'ready',
      checks: { postgres: 'ok', redis: 'ok' },
    });
    expect(fakes.queryRaw).toHaveBeenCalledTimes(2); // statement_timeout, then SELECT 1
    expect(fakes.ping).toHaveBeenCalledTimes(1);
  });

  it('reports redis as not_configured, and stays ready, when REDIS_URL is unset', async () => {
    delete process.env.REDIS_URL;
    const { service, fakes } = build();
    await expect(service.checkReadiness()).resolves.toEqual({
      status: 'ready',
      checks: { postgres: 'ok', redis: 'not_configured' },
    });
    expect(fakes.ping).not.toHaveBeenCalled();
  });

  it('is not ready when postgres fails', async () => {
    delete process.env.REDIS_URL;
    const { service, fakes } = build();
    fakes.queryRaw.mockRejectedValue(new Error('connection refused'));
    await expect(service.checkReadiness()).resolves.toEqual({
      status: 'not_ready',
      checks: { postgres: 'down', redis: 'not_configured' },
    });
  });

  it('is not ready when redis is configured but not connected', async () => {
    process.env.REDIS_URL = 'redis://127.0.0.1:1';
    const { service, fakes } = build();
    fakes.redis.isConnected.mockReturnValue(false);
    await expect(service.checkReadiness()).resolves.toEqual({
      status: 'not_ready',
      checks: { postgres: 'ok', redis: 'down' },
    });
    expect(fakes.ping).not.toHaveBeenCalled();
  });

  it('is not ready when the redis PING fails', async () => {
    process.env.REDIS_URL = 'redis://127.0.0.1:6379';
    const { service, fakes } = build();
    fakes.ping.mockRejectedValue(new Error('boom'));
    await expect(service.checkReadiness()).resolves.toMatchObject({
      status: 'not_ready',
      checks: { redis: 'down' },
    });
  });

  it('sets a transaction-local statement_timeout equal to the JS timeout before SELECT 1', async () => {
    delete process.env.REDIS_URL;
    const { service, fakes } = build();
    await service.checkReadiness();
    const calls = fakes.queryRaw.mock.calls as Array<[TemplateStringsArray, ...unknown[]]>;
    expect(calls[0]![0].join('?')).toBe("SELECT set_config('statement_timeout', ?, true)");
    expect(calls[0]![1]).toBe(String(READINESS_CHECK_TIMEOUT_MS));
    expect(calls[1]![0].join('?')).toBe('SELECT 1');
  });

  it('counts a dependency that never answers as down after the timeout', async () => {
    jest.useFakeTimers();
    delete process.env.REDIS_URL;
    const { service, fakes } = build();
    fakes.queryRaw.mockResolvedValueOnce([]).mockReturnValue(new Promise(() => undefined));
    const pending = service.checkReadiness();
    await jest.advanceTimersByTimeAsync(READINESS_CHECK_TIMEOUT_MS + 10);
    await expect(pending).resolves.toMatchObject({
      status: 'not_ready',
      checks: { postgres: 'down' },
    });
  });
});

describe('HealthController', () => {
  const report = (status: 'ready' | 'not_ready') =>
    ({ status, checks: { postgres: 'ok', redis: 'not_configured' } }) as const;

  it('ready returns the report when ready', async () => {
    const controller = new HealthController({
      checkReadiness: async () => report('ready'),
    } as never);
    await expect(controller.ready()).resolves.toEqual(report('ready'));
  });

  it('ready answers 503 with the report when not ready', async () => {
    const controller = new HealthController({
      checkReadiness: async () => report('not_ready'),
    } as never);
    const error = await controller.ready().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as ServiceUnavailableException).getStatus()).toBe(503);
    expect((error as ServiceUnavailableException).getResponse()).toEqual(report('not_ready'));
  });

  it('liveness stays static and never calls a dependency', () => {
    const checkReadiness = jest.fn();
    const controller = new HealthController({ checkReadiness } as never);
    expect(controller.check()).toMatchObject({ status: 'healthy', service: 'core-api' });
    expect(checkReadiness).not.toHaveBeenCalled();
  });
});
