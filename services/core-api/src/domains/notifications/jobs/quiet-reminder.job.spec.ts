import { Logger } from '@nestjs/common';
import { CronLockService } from '../../../common/redis/cron-lock.service';
import { createDisconnectedRedisService } from '../../../common/redis/testing/mock-redis';
import { NotificationType } from '../notification-content';
import { QuietReminderJob, QUIET_REMINDER_BATCH_LIMIT } from './quiet-reminder.job';

const NOW = new Date('2026-11-28T10:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

function build(due: Array<{ conversationId: string; userId: string; otherUserId: string }>) {
  const marked = new Set<string>();
  const prisma = {
    $queryRaw: jest.fn().mockResolvedValue(due),
    conversation: {
      updateMany: jest.fn(async ({ where }: { where: { id: string } }) => {
        if (marked.has(where.id)) return { count: 0 };
        marked.add(where.id);
        return { count: 1 };
      }),
    },
  };
  const notifications = { send: jest.fn().mockResolvedValue(undefined) };
  const cronLock = new CronLockService(createDisconnectedRedisService());
  const job = new QuietReminderJob(prisma as never, notifications as never, cronLock);
  return { job, prisma, notifications, cronLock, marked };
}

describe('QuietReminderJob', () => {
  afterEach(() => jest.restoreAllMocks());

  it('queries with a 5 day cutoff', async () => {
    const { job, prisma } = build([]);
    await job.run(NOW);
    const values = prisma.$queryRaw.mock.calls[0]!.slice(1) as unknown[];
    expect(values[0]).toEqual(new Date(NOW.getTime() - 5 * DAY));
  });

  it('sends one quiet reminder to the user who owes the reply, with the marker set first', async () => {
    const { job, prisma, notifications } = build([
      { conversationId: 'c1', userId: 'me', otherUserId: 'lotte' },
    ]);

    const summary = await job.run(NOW);

    expect(summary).toMatchObject({ due: 1, claimed: 1, limitHit: false });
    expect(prisma.conversation.updateMany).toHaveBeenCalledWith({
      where: { id: 'c1', quietReminderSentAt: null },
      data: { quietReminderSentAt: NOW },
    });
    expect(notifications.send).toHaveBeenCalledTimes(1);
    expect(notifications.send).toHaveBeenCalledWith('me', NotificationType.QUIET_REMINDER, {
      otherUserId: 'lotte',
      conversationId: 'c1',
    });
  });

  it('is sent once: a conversation that is already marked is not pushed again', async () => {
    const { job, notifications } = build([
      { conversationId: 'c1', userId: 'me', otherUserId: 'lotte' },
    ]);
    await job.run(NOW);
    const second = await job.run(NOW);
    expect(second.claimed).toBe(0);
    expect(notifications.send).toHaveBeenCalledTimes(1);
  });

  it('hands every due row to send() (opt-out / block checks live there) and marks it anyway', async () => {
    const { job, notifications, marked } = build([
      { conversationId: 'c1', userId: 'optout', otherUserId: 'x' },
      { conversationId: 'c2', userId: 'me', otherUserId: 'y' },
    ]);
    await job.run(NOW);
    expect(marked).toEqual(new Set(['c1', 'c2']));
    expect(notifications.send).toHaveBeenCalledTimes(2);
  });

  it('warns when the batch limit is hit', async () => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const rows = Array.from({ length: QUIET_REMINDER_BATCH_LIMIT }, (_, i) => ({
      conversationId: `c${i}`,
      userId: 'me',
      otherUserId: 'o',
    }));
    const { job } = build(rows);
    const summary = await job.run(NOW);
    expect(summary.limitHit).toBe(true);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('hit its limit'));
  });

  it('cron handler respects the lease lock', async () => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const { job, prisma, cronLock } = build([]);
    const handle = await cronLock.acquire('chat-quiet-reminder');
    expect(handle).not.toBeNull();
    await job.handleCron();
    expect(prisma.$queryRaw).not.toHaveBeenCalled();

    await cronLock.release(handle!);
    await job.handleCron();
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('a failure in the run is logged, not thrown', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { job, prisma } = build([]);
    prisma.$queryRaw.mockRejectedValue(new Error('db down'));
    await expect(job.handleCron()).resolves.toBeUndefined();
  });
});
