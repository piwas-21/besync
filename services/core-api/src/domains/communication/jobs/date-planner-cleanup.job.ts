/**
 * Date Planner Cleanup Job (T-071)
 *
 * Daily retention for the date planner, in Europe/Amsterdam days:
 *  - free evenings: a user's set in a conversation is deleted once ALL of its dates have passed
 *    (it is also deleted the moment a plan is confirmed or the chat is closed or blocked);
 *  - plans (with their check-ins, by cascade) are deleted 30 days after their date.
 *
 * One instance only (Redis lease lock). Logs counts only.
 *
 * @module Communication/DatePlanner
 */

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CronLockService } from '../../../common/redis/cron-lock.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { addDays, amsterdamToday, parseDay } from '../date-planner/amsterdam-time';

/** A plan is kept this many days after its date. */
export const PLAN_RETENTION_DAYS = 30;

export interface DatePlannerCleanupSummary {
  availabilityDeleted: number;
  plansDeleted: number;
}

@Injectable()
export class DatePlannerCleanupJob {
  private readonly logger = new Logger(DatePlannerCleanupJob.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly cronLock: CronLockService
  ) {}

  /** Daily at 04:30 server time (after the device token cleanup at 04:00). */
  @Cron('0 30 4 * * *', { name: 'date-planner-cleanup' })
  async handleCron(): Promise<void> {
    try {
      const outcome = await this.cronLock.runExclusive('date-planner-cleanup', () => this.run());
      if (!outcome.acquired) {
        this.logger.log('Date planner cleanup skipped: another instance holds the lock');
      }
    } catch (error) {
      const name = error instanceof Error ? error.name : typeof error;
      this.logger.error(`Date planner cleanup failed: ${name}`);
    }
  }

  async run(now: Date = new Date()): Promise<DatePlannerCleanupSummary> {
    const summary: DatePlannerCleanupSummary = { availabilityDeleted: 0, plansDeleted: 0 };
    if (this.running) return summary;
    this.running = true;
    try {
      const today = amsterdamToday(now);
      const todayDate = parseDay(today)!;
      const planCutoff = parseDay(addDays(today, -PLAN_RETENTION_DAYS))!;

      // Only sets whose newest date is already in the past
      summary.availabilityDeleted = await this.prisma.$executeRaw`
        DELETE FROM "date_availability" a
        WHERE a."date" < ${todayDate}
          AND NOT EXISTS (
            SELECT 1 FROM "date_availability" b
            WHERE b."conversation_id" = a."conversation_id"
              AND b."user_id" = a."user_id"
              AND b."date" >= ${todayDate}
          )`;

      const plans = await this.prisma.datePlan.deleteMany({ where: { date: { lt: planCutoff } } });
      summary.plansDeleted = plans.count;
    } finally {
      this.running = false;
    }
    this.logger.log(
      `Date planner cleanup finished: ${summary.availabilityDeleted} evenings, ${summary.plansDeleted} plans deleted`
    );
    return summary;
  }
}
