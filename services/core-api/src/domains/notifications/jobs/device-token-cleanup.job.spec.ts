import { Logger } from '@nestjs/common';
import { CronLockService } from '../../../common/redis/cron-lock.service';
import { createDisconnectedRedisService } from '../../../common/redis/testing/mock-redis';
import { DeviceTokenCleanupJob, DEVICE_TOKEN_CLEANUP_BATCH_SIZE } from './device-token-cleanup.job';
import { deviceTokenCutoff, resolveDeviceTokenTtlDays } from '../config/device-token-config';

const NOW = new Date('2026-06-01T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

function build(rows: { id: string; lastSeenAt: Date }[], env: Record<string, string> = {}) {
  const table = new Map(rows.map((r) => [r.id, r]));
  const prisma = {
    deviceToken: {
      findMany: jest.fn(async (args: any) =>
        [...table.values()]
          .filter((r) => r.lastSeenAt < args.where.lastSeenAt.lt)
          .sort((a, b) => a.lastSeenAt.getTime() - b.lastSeenAt.getTime())
          .slice(0, args.take)
          .map((r) => ({ id: r.id }))
      ),
      deleteMany: jest.fn(async (args: any) => {
        let count = 0;
        for (const id of args.where.id.in as string[]) if (table.delete(id)) count += 1;
        return { count };
      }),
    },
  };
  const cronLock = new CronLockService(createDisconnectedRedisService());
  const job = new DeviceTokenCleanupJob(
    prisma as never,
    { get: (k: string) => env[k] } as never,
    cronLock
  );
  return { job, prisma, table, cronLock };
}

describe('resolveDeviceTokenTtlDays', () => {
  it('defaults to 30 and reads whole days', () => {
    expect(resolveDeviceTokenTtlDays(undefined)).toBe(30);
    expect(resolveDeviceTokenTtlDays('')).toBe(30);
    expect(resolveDeviceTokenTtlDays(' 7 ')).toBe(7);
  });

  it.each(['0', '-1', '1.5', 'soon', '99999'])(
    'rejects %j (a typo must not wipe every token)',
    (v) => {
      expect(() => resolveDeviceTokenTtlDays(v)).toThrow(/DEVICE_TOKEN_TTL_DAYS/);
    }
  );

  it('computes the cutoff', () => {
    expect(deviceTokenCutoff(NOW, 30).getTime()).toBe(NOW.getTime() - 30 * DAY);
  });
});

describe('DeviceTokenCleanupJob', () => {
  afterEach(() => jest.restoreAllMocks());

  it('deletes tokens not seen for more than 30 days and keeps fresh ones', async () => {
    const { job, table } = build([
      { id: 'old', lastSeenAt: new Date(NOW.getTime() - 31 * DAY) },
      { id: 'edge', lastSeenAt: new Date(NOW.getTime() - 30 * DAY) },
      { id: 'fresh', lastSeenAt: new Date(NOW.getTime() - 1 * DAY) },
    ]);

    await expect(job.run(NOW)).resolves.toBe(1);

    expect([...table.keys()].sort()).toEqual(['edge', 'fresh']);
  });

  it('honours DEVICE_TOKEN_TTL_DAYS', async () => {
    const { job, table } = build(
      [
        { id: 'a', lastSeenAt: new Date(NOW.getTime() - 8 * DAY) },
        { id: 'b', lastSeenAt: new Date(NOW.getTime() - 6 * DAY) },
      ],
      { DEVICE_TOKEN_TTL_DAYS: '7' }
    );

    await job.run(NOW);

    expect([...table.keys()]).toEqual(['b']);
  });

  it('works in batches', async () => {
    const total = DEVICE_TOKEN_CLEANUP_BATCH_SIZE * 2 + 10;
    const rows = Array.from({ length: total }, (_, i) => ({
      id: `t${i}`,
      lastSeenAt: new Date(NOW.getTime() - 60 * DAY),
    }));
    const { job, prisma, table } = build(rows);

    await expect(job.run(NOW)).resolves.toBe(total);

    expect(table.size).toBe(0);
    expect(prisma.deviceToken.deleteMany).toHaveBeenCalledTimes(3);
  });

  it('logs counts only, never a token or user id', async () => {
    const { job } = build([
      { id: 'ExponentPushToken[secret]', lastSeenAt: new Date(NOW.getTime() - 60 * DAY) },
    ]);
    const lines: string[] = [];
    jest
      .spyOn((job as any).logger, 'log')
      .mockImplementation((m: unknown) => void lines.push(String(m)));

    await job.run(NOW);

    expect(lines.join('\n')).toMatch(/1 stale tokens deleted/);
    expect(lines.join('\n')).not.toMatch(/secret|ExponentPushToken/);
  });

  it('handleCron never throws into the scheduler', async () => {
    const { job, prisma } = build([]);
    prisma.deviceToken.findMany.mockRejectedValue(new Error('db down'));

    await expect(job.handleCron()).resolves.toBeUndefined();
  });

  it('skips the run when another instance holds the lock, and logs it', async () => {
    const { job, prisma, cronLock } = build([
      { id: 'old', lastSeenAt: new Date(Date.now() - 90 * DAY) },
    ]);
    const lines: string[] = [];
    jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation((m: unknown) => void lines.push(String(m)));
    const held = await cronLock.acquire('device-token-cleanup');

    await job.handleCron();

    expect(prisma.deviceToken.findMany).not.toHaveBeenCalled();
    expect(lines.join('\n')).toMatch(/skipped.*another instance/);
    await cronLock.release(held!);
  });

  it('takes the lock for the run and holds it briefly afterwards so a late replica skips', async () => {
    const { job, table, cronLock } = build([
      { id: 'old', lastSeenAt: new Date(Date.now() - 90 * DAY) },
    ]);
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    await job.handleCron();

    expect(table.size).toBe(0);
    await expect(cronLock.acquire('device-token-cleanup')).resolves.toBeNull();
  });

  it('is registered as a daily job', () => {
    expect(
      Reflect.getMetadata('SCHEDULE_CRON_OPTIONS', DeviceTokenCleanupJob.prototype.handleCron)
    ).toMatchObject({
      name: 'device-token-cleanup',
    });
  });
});
