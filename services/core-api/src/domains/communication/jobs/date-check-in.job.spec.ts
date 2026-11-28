import { Logger } from '@nestjs/common';
import { CronLockService } from '../../../common/redis/cron-lock.service';
import {
  connectSecondInstance,
  createMockRedisService,
} from '../../../common/redis/testing/mock-redis';
import { NotificationType } from '../../notifications/notification-content';
import { DATE_CHECK_IN_BATCH_LIMIT, DateCheckInJob } from './date-check-in.job';

const NOW = new Date('2026-12-05T19:35:00Z');
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);

interface Row {
  id: string;
  userId: string;
  at: Date;
  planId: string;
  plan: {
    conversationId: string;
    conversation: { match: { user1Id: string; user2Id: string } };
  };
}

function row(id: string, at: Date, userId = 'me'): Row {
  return {
    id,
    userId,
    at,
    planId: `plan-${id}`,
    plan: {
      conversationId: `conv-${id}`,
      conversation: { match: { user1Id: 'me', user2Id: 'lotte' } },
    },
  };
}

function build(rows: Row[], lock = new CronLockService(createMockRedisService())) {
  const claimed = new Set<string>();
  const prisma = {
    dateCheckIn: {
      findMany: jest.fn().mockResolvedValue(rows),
      updateMany: jest.fn(async ({ where }: { where: { id: string } }) => {
        if (claimed.has(where.id)) return { count: 0 };
        claimed.add(where.id);
        return { count: 1 };
      }),
    },
  };
  const notifications = { send: jest.fn().mockResolvedValue(undefined) };
  const job = new DateCheckInJob(prisma as never, notifications as never, lock);
  return { job, prisma, notifications, claimed, lock };
}

describe('DateCheckInJob', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('looks for unsent check-ins that are due on a CONFIRMED plan, oldest first, capped', async () => {
    const { job, prisma } = build([]);
    await job.run(NOW);
    expect(prisma.dateCheckIn.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          sentAt: null,
          at: { lte: NOW },
          plan: { state: 'CONFIRMED', conversation: { match: { status: 'ACTIVE' } } },
        },
        orderBy: { at: 'asc' },
        take: DATE_CHECK_IN_BATCH_LIMIT,
      })
    );
  });

  it('claims the row first, then sends the owner one DATE_CHECK_IN push', async () => {
    const { job, prisma, notifications } = build([row('1', minutesAgo(2))]);
    const order: string[] = [];
    prisma.dateCheckIn.updateMany.mockImplementation(async () => {
      order.push('claim');
      return { count: 1 };
    });
    notifications.send.mockImplementation(async () => {
      order.push('push');
    });

    const summary = await job.run(NOW);

    expect(order).toEqual(['claim', 'push']);
    expect(summary).toMatchObject({ due: 1, sent: 1, skipped: 0 });
    expect(prisma.dateCheckIn.updateMany).toHaveBeenCalledWith({
      where: { id: '1', sentAt: null },
      data: { sentAt: NOW },
    });
    expect(notifications.send).toHaveBeenCalledWith('me', NotificationType.DATE_CHECK_IN, {
      otherUserId: 'lotte',
      conversationId: 'conv-1',
      planId: 'plan-1',
    });
  });

  it('sends at most once even if the job runs twice (or on two instances)', async () => {
    const { job, notifications } = build([row('1', minutesAgo(1))]);
    await job.run(NOW);
    const second = await job.run(NOW);
    expect(second.sent).toBe(0);
    expect(notifications.send).toHaveBeenCalledTimes(1);
  });

  it('marks a check-in that is more than an hour late without pushing it', async () => {
    const { job, notifications, claimed } = build([
      row('old', minutesAgo(90)),
      row('ok', minutesAgo(5)),
    ]);
    const summary = await job.run(NOW);
    expect(summary).toMatchObject({ due: 2, sent: 1, skipped: 1 });
    expect(claimed).toEqual(new Set(['old', 'ok']));
    expect(notifications.send).toHaveBeenCalledTimes(1);
  });

  it('warns when the batch cap is hit', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const rows = Array.from({ length: DATE_CHECK_IN_BATCH_LIMIT }, (_, i) =>
      row(String(i), minutesAgo(1))
    );
    const { job } = build(rows);
    const summary = await job.run(NOW);
    expect(summary.limitHit).toBe(true);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('hit its limit'));
  });

  it('does not warn below the cap', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const { job } = build([row('1', minutesAgo(1))]);
    await job.run(NOW);
    expect(warn).not.toHaveBeenCalled();
  });

  it('two instances on one Redis: only the lease holder runs', async () => {
    const redisA = createMockRedisService();
    const redisB = connectSecondInstance(redisA);
    const a = build([row('1', minutesAgo(1))], new CronLockService(redisA));
    const b = build([row('1', minutesAgo(1))], new CronLockService(redisB));

    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    a.prisma.dateCheckIn.findMany.mockImplementation(async () => {
      await gate;
      return [];
    });

    const running = a.job.handleCron();
    await new Promise((resolve) => setImmediate(resolve));
    await b.job.handleCron();
    expect(b.prisma.dateCheckIn.findMany).not.toHaveBeenCalled();

    release();
    await running;
    expect(a.prisma.dateCheckIn.findMany).toHaveBeenCalledTimes(1);
  });

  it('keeps a short lease after a run (a skewed replica skips) but never until the next 5 minute tick', async () => {
    const redis = createMockRedisService();
    const { job, prisma, lock } = build([], new CronLockService(redis));
    await job.handleCron();
    expect(await lock.acquire('date-check-in')).toBeNull(); // still held right after the run
    const ttl = await redis.getClient().pttl('cron-lock:date-check-in');
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(60_000);
    expect(prisma.dateCheckIn.findMany).toHaveBeenCalledTimes(1);
  });

  it('a failure is logged, not thrown, and releases the lock', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { job, prisma, lock } = build([]);
    prisma.dateCheckIn.findMany.mockRejectedValue(new Error('db down'));
    await expect(job.handleCron()).resolves.toBeUndefined();
    const handle = await lock.acquire('date-check-in');
    expect(handle).not.toBeNull();
  });
});
