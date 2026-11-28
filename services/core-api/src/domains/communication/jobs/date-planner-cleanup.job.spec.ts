import { Logger } from '@nestjs/common';
import { CronLockService } from '../../../common/redis/cron-lock.service';
import { createMockRedisService } from '../../../common/redis/testing/mock-redis';
import { DatePlannerCleanupJob } from './date-planner-cleanup.job';

function build() {
  const prisma = {
    $executeRaw: jest.fn().mockResolvedValue(3),
    datePlan: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }) },
  };
  const lock = new CronLockService(createMockRedisService());
  return { job: new DatePlannerCleanupJob(prisma as never, lock), prisma, lock };
}

describe('DatePlannerCleanupJob', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('deletes evenings whose dates have all passed, counting the Amsterdam day', async () => {
    const { job, prisma } = build();
    // 2026-12-06 00:30 in Amsterdam, still the 5th in UTC
    const summary = await job.run(new Date('2026-12-05T23:30:00Z'));

    expect(summary).toEqual({ availabilityDeleted: 3, plansDeleted: 2 });
    const [strings, ...values] = prisma.$executeRaw.mock.calls[0]! as [
      TemplateStringsArray,
      ...Date[],
    ];
    const sql = strings.join('?');
    expect(sql).toContain('DELETE FROM "date_availability"');
    expect(sql).toContain('NOT EXISTS'); // a set is kept while any of its dates is still ahead
    expect(values.map((d) => d.toISOString())).toEqual([
      '2026-12-06T00:00:00.000Z',
      '2026-12-06T00:00:00.000Z',
    ]);
  });

  it('deletes plans 30 days after their date, with check-ins by cascade', async () => {
    const { job, prisma } = build();
    await job.run(new Date('2026-12-05T10:00:00Z'));
    // a plan on 2026-11-05 is exactly 30 days old and stays; the 4th and before go
    expect(prisma.datePlan.deleteMany).toHaveBeenCalledWith({
      where: { date: { lt: new Date('2026-11-05T00:00:00Z') } },
    });
  });

  it('one instance only: a held lease skips the run', async () => {
    const { job, prisma, lock } = build();
    const handle = await lock.acquire('date-planner-cleanup');
    await job.handleCron();
    expect(prisma.datePlan.deleteMany).not.toHaveBeenCalled();
    await lock.release(handle!);
    await job.handleCron();
    expect(prisma.datePlan.deleteMany).toHaveBeenCalledTimes(1);
  });

  it('a failure is logged, not thrown', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { job, prisma } = build();
    prisma.$executeRaw.mockRejectedValue(new Error('db down'));
    await expect(job.handleCron()).resolves.toBeUndefined();
  });
});
