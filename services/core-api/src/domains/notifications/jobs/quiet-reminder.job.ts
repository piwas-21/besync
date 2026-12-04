/**
 * Quiet Reminder Job (T-073)
 *
 * Runs daily. For every conversation that has been "your turn" for a user for at least
 * QUIET_REMINDER_AFTER_DAYS (the match is ACTIVE, both accounts ACTIVE, no block, the latest
 * message is from the other person and is at least that old) it sends ONE push to that user:
 * "<first name> is waiting for your reply". The push never contains message content and follows
 * the user's notification preference (the "new message" switch) and the usual push rules.
 *
 * The marker `conversations.quiet_reminder_sent_at` is claimed (compare-and-set on NULL) BEFORE
 * the push, so a conversation is handled at most once, ever: an opted-out user or a user without
 * a device is not retried every day, and two instances never push twice. Bounded per run
 * (QUIET_REMINDER_BATCH_LIMIT); when the limit is hit a warning is logged and the rest follows the
 * next day. Logs counts only.
 *
 * @module Notifications
 */

import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CronLockService } from '../../../common/redis/cron-lock.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { QUIET_REMINDER_AFTER_DAYS } from '../../communication/services/your-turn.service';
import { NotificationType } from '../notification-content';
import { NotificationsService } from '../services/notifications.service';
import { inSequence } from '../../../common/async/in-sequence';

/** Conversations handled per run; the rest waits for the next day. */
export const QUIET_REMINDER_BATCH_LIMIT = 500;
const DAY_MS = 24 * 60 * 60 * 1000;

interface DueRow {
  conversationId: string;
  /** The user who owes the reply. */
  userId: string;
  /** The person waiting. */
  otherUserId: string;
}

export interface QuietReminderSummary {
  due: number;
  claimed: number;
  limitHit: boolean;
}

@Injectable()
export class QuietReminderJob {
  private readonly logger = new Logger(QuietReminderJob.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly cronLock: CronLockService
  ) {}

  /** Daily at 10:00 server time. One instance only: the others find the Redis lease held. */
  @Cron(CronExpression.EVERY_DAY_AT_10AM, { name: 'chat-quiet-reminder' })
  async handleCron(): Promise<void> {
    try {
      const outcome = await this.cronLock.runExclusive('chat-quiet-reminder', () => this.run());
      if (!outcome.acquired) {
        this.logger.log('Quiet reminder skipped: another instance holds the lock');
      }
    } catch (error) {
      const name = error instanceof Error ? error.name : typeof error;
      this.logger.error(`Quiet reminder failed: ${name}`);
    }
  }

  async run(now: Date = new Date()): Promise<QuietReminderSummary> {
    const summary: QuietReminderSummary = { due: 0, claimed: 0, limitHit: false };
    if (this.running) return summary;
    this.running = true;
    try {
      const cutoff = new Date(now.getTime() - QUIET_REMINDER_AFTER_DAYS * DAY_MS);
      const rows = await this.findDue(cutoff);
      summary.due = rows.length;
      summary.limitHit = rows.length >= QUIET_REMINDER_BATCH_LIMIT;
      if (summary.limitHit) {
        this.logger.warn(
          `Quiet reminder hit its limit (${QUIET_REMINDER_BATCH_LIMIT}); the rest follows tomorrow`
        );
      }
      // One at a time: each row is claimed and pushed before the next
      await inSequence(rows, async (row) => {
        const { count } = await this.prisma.conversation.updateMany({
          where: { id: row.conversationId, quietReminderSentAt: null },
          data: { quietReminderSentAt: now },
        });
        if (count === 0) return; // another instance got it
        summary.claimed += 1;
        // Never throws; opt-out, blocks and inactive accounts are handled inside send()
        await this.notifications.send(row.userId, NotificationType.QUIET_REMINDER, {
          otherUserId: row.otherUserId,
          conversationId: row.conversationId,
        });
      });
    } finally {
      this.running = false;
    }
    this.logger.log(
      `Quiet reminder finished: ${summary.claimed} reminders (of ${summary.due} due)`
    );
    return summary;
  }

  private findDue(cutoff: Date): Promise<DueRow[]> {
    return this.prisma.$queryRaw<DueRow[]>`
      SELECT c."id" AS "conversationId",
             last."recipient_id" AS "userId",
             last."sender_id" AS "otherUserId"
      FROM "conversations" c
      JOIN "matches" m ON m."id" = c."match_id"
      JOIN LATERAL (
        SELECT msg."sender_id", msg."created_at",
               CASE WHEN msg."sender_id" = m."user1_id" THEN m."user2_id" ELSE m."user1_id" END AS "recipient_id"
        FROM "messages" msg
        WHERE msg."conversation_id" = c."id"
        ORDER BY msg."created_at" DESC, msg."id" DESC
        LIMIT 1
      ) last ON TRUE
      JOIN "users" u1 ON u1."id" = m."user1_id"
      JOIN "users" u2 ON u2."id" = m."user2_id"
      WHERE c."quiet_reminder_sent_at" IS NULL
        AND m."status" = 'ACTIVE'
        AND last."created_at" <= ${cutoff}
        AND u1."account_status" = 'ACTIVE' AND u1."deleted_at" IS NULL
        AND u2."account_status" = 'ACTIVE' AND u2."deleted_at" IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM "blocks" b
          WHERE (b."blocker_user_id" = m."user1_id" AND b."blocked_user_id" = m."user2_id")
             OR (b."blocker_user_id" = m."user2_id" AND b."blocked_user_id" = m."user1_id")
        )
      ORDER BY last."created_at" ASC
      LIMIT ${QUIET_REMINDER_BATCH_LIMIT}`;
  }
}
