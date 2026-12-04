/**
 * Date Check-in Job (T-071)
 *
 * Every 5 minutes: for each check-in time that has come (and is not older than an hour, so a long
 * outage never sends "how is your date going?" long after the date) of a CONFIRMED plan, the owner
 * gets ONE push: "How is your date going? Tap to check in." The push never contains the other
 * person's name or the place (see buildPushContent). Nobody else ever sees the check-in.
 *
 * Like the quiet reminder, the row is claimed (compare-and-set on `sent_at IS NULL`) BEFORE the
 * push, so a check-in is handled at most once even when two instances run, and a user without a
 * device is not retried. A Redis lease lock keeps the run on one instance; the run is capped
 * (DATE_CHECK_IN_BATCH_LIMIT) and a warning is logged when the cap is hit (the rest follows in the
 * next run, five minutes later). Logs counts only.
 *
 * @module Communication/DatePlanner
 */

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { CronLockService } from '../../../common/redis/cron-lock.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { NotificationType } from '../../notifications/notification-content';
import { NotificationsService } from '../../notifications/services/notifications.service';
import { inSequence } from '../../../common/async/in-sequence';

/** Check-ins handled per run. */
export const DATE_CHECK_IN_BATCH_LIMIT = 200;
/** A check-in that is later than this when the job finds it is dropped (marked, not pushed). */
export const DATE_CHECK_IN_MAX_LATE_MS = 60 * 60 * 1000;
/** The lock lease is shorter than the 5 minute schedule. */
export const DATE_CHECK_IN_LOCK_TTL_MS = 4 * 60 * 1000;
/** Kept briefly after a run so a replica with a skewed clock skips; well under 5 minutes. */
export const DATE_CHECK_IN_LOCK_HOLD_MS = 60 * 1000;

export interface DateCheckInSummary {
  due: number;
  sent: number;
  skipped: number;
  limitHit: boolean;
}

@Injectable()
export class DateCheckInJob {
  private readonly logger = new Logger(DateCheckInJob.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly cronLock: CronLockService
  ) {}

  /** Every 5 minutes. One instance only: the others find the Redis lease held. */
  @Cron('0 */5 * * * *', { name: 'date-check-in' })
  async handleCron(): Promise<void> {
    try {
      const outcome = await this.cronLock.runExclusive(
        'date-check-in',
        () => this.run(),
        DATE_CHECK_IN_LOCK_TTL_MS,
        DATE_CHECK_IN_LOCK_HOLD_MS
      );
      if (!outcome.acquired) {
        this.logger.log('Date check-in skipped: another instance holds the lock');
      }
    } catch (error) {
      const name = error instanceof Error ? error.name : typeof error;
      this.logger.error(`Date check-in failed: ${name}`);
    }
  }

  async run(now: Date = new Date()): Promise<DateCheckInSummary> {
    const summary: DateCheckInSummary = { due: 0, sent: 0, skipped: 0, limitHit: false };
    if (this.running) return summary;
    this.running = true;
    try {
      const oldest = new Date(now.getTime() - DATE_CHECK_IN_MAX_LATE_MS);
      const rows = await this.prisma.dateCheckIn.findMany({
        where: {
          sentAt: null,
          at: { lte: now },
          plan: { state: 'CONFIRMED', conversation: { match: { status: 'ACTIVE' } } },
        },
        orderBy: { at: 'asc' },
        take: DATE_CHECK_IN_BATCH_LIMIT,
        select: {
          id: true,
          userId: true,
          at: true,
          planId: true,
          plan: {
            select: {
              conversationId: true,
              conversation: { select: { match: { select: { user1Id: true, user2Id: true } } } },
            },
          },
        },
      });
      summary.due = rows.length;
      summary.limitHit = rows.length >= DATE_CHECK_IN_BATCH_LIMIT;
      if (summary.limitHit) {
        this.logger.warn(
          `Date check-in hit its limit (${DATE_CHECK_IN_BATCH_LIMIT}); the rest follows in the next run`
        );
      }

      // One at a time: each row is claimed and pushed before the next
      await inSequence(rows, async (row) => {
        const { count } = await this.prisma.dateCheckIn.updateMany({
          where: { id: row.id, sentAt: null },
          data: { sentAt: now },
        });
        if (count === 0) return; // another instance got it
        if (row.at < oldest) {
          summary.skipped += 1; // too late to be useful: marked, not pushed
          return;
        }
        const match = row.plan.conversation.match;
        const otherUserId = match.user1Id === row.userId ? match.user2Id : match.user1Id;
        summary.sent += 1;
        // Never throws; account state and blocks are handled inside send(). The name and the
        // place are not part of the push (the other user's id is only used for the block check).
        await this.notifications.send(row.userId, NotificationType.DATE_CHECK_IN, {
          otherUserId,
          conversationId: row.plan.conversationId,
          planId: row.planId,
        });
      });
    } finally {
      this.running = false;
    }
    if (summary.due > 0) {
      this.logger.log(
        `Date check-in finished: ${summary.sent} sent, ${summary.skipped} too late (of ${summary.due} due)`
      );
    }
    return summary;
  }
}
