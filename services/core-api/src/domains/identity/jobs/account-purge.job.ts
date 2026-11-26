/**
 * Account Purge Job (GDPR Art. 17: the hard delete after the grace period)
 *
 * Runs daily. Accounts that were soft-deleted (accountStatus DELETED) more than
 * ACCOUNT_PURGE_AFTER_DAYS ago (default 30, the period promised to the user) are erased:
 *
 *  1. R2 objects:    photos/<id>/, staging/<id>/, voice/<id>/, verification/<id>/ (every page).
 *  2. Rows WITHOUT a foreign key to users (nothing cascades to them): Soul ID challenges, email
 *     verification and password reset tokens, daily picks, shadow profile, referrals, voice
 *     sessions, relationships.
 *  3. payment_webhook_events: `pause:<id>:*` rows are deleted; every other row that points at the
 *     user (the `txn:` / `txnh:` / `refund:` / `refundh:` markers and processed webhook ids) is
 *     KEPT with app_user_id set to NULL. The markers must survive: a store transaction is granted
 *     at most once, ever, and a refunded purchase must never be granted later.
 *  4. The user row. Everything with ON DELETE CASCADE goes with it: profile (photos, prompt
 *     answers), vault, likes, matches (and so their conversations and messages), blocks, slots,
 *     reputations, subscriptions, reports filed by and against the user, sync signals, refresh
 *     tokens, device tokens, notification preferences, consent records. `referred_by_id` of people
 *     the user referred is set to NULL.
 *  5. Redis (best effort, after the commit): the login lockout state of the user's email and the
 *     deletion-proof lockout. Other Redis keys are not user-keyed and expire by TTL within minutes
 *     (token blacklist, revoked families) or hours (mail rate limits).
 *
 * NOT erased (documented retention): `donations` rows. They are financial records without a
 * foreign key and with a mandatory user id; they stay as a legal-obligation exception (Art. 17(3)(b))
 * and once the user row is gone they only reference an id that no longer resolves to anybody.
 *
 * Safety properties:
 *  - Idempotent and safe to re-run: deleting nothing succeeds, a crashed run resumes next day.
 *  - Each account is purged in ONE transaction holding `SELECT ... FOR UPDATE SKIP LOCKED` on its
 *    user row, with the status and the cutoff RE-CHECKED under the lock. A reactivation (status
 *    back to ACTIVE) either commits first (the purge then skips the account) or waits for the
 *    purge; two instances never purge the same account twice.
 *  - R2 is emptied BEFORE the rows go (inside the same transaction): a failed R2 call rolls back
 *    and the account is retried, so the row that lets us find the objects is never deleted first.
 *  - Processed in batches; a failing account never stops the others.
 *  - Logs counts only, never ids, emails or file names.
 *
 * @module Identity/Gdpr
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../../common/prisma/prisma.service';
import type { Prisma } from '../../../../prisma/generated/prisma/client';
import { LoginBackoffService } from '../../../common/redis/login-backoff.service';
import { StorageService } from '../../../common/storage/storage.service';
import { purgeCutoff, resolvePurgeAfterDays } from '../config/account-purge-config';
import { DELETE_REAUTH_SCOPE } from '../services/deletion-reauth.service';

/** Accounts handled per database round trip. */
export const PURGE_BATCH_SIZE = 50;
/** Upper bound per run; the rest waits for the next run (accounts are removed as they are done). */
export const PURGE_MAX_PER_RUN = 1000;
/** One account's transaction also waits for R2; generous timeout (ms). */
const PURGE_TX_TIMEOUT_MS = 120_000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** R2 "folders" that hold per-user objects (see StorageService key generators). */
export const USER_STORAGE_PREFIXES = ['photos', 'staging', 'voice', 'verification'] as const;

export interface PurgeSummary {
  /** Accounts found past the grace period (this run). */
  candidates: number;
  purged: number;
  /** Reactivated or locked by another instance between listing and purging: left alone. */
  skipped: number;
  failed: number;
  r2Objects: number;
  /** pause log rows deleted */
  pauseRows: number;
  /** txn/refund markers and processed webhook ids kept with app_user_id = NULL */
  anonymizedPaymentRows: number;
}

type PurgeOutcome =
  | { status: 'skipped' }
  | { status: 'purged'; r2Objects: number; pauseRows: number; anonymizedPaymentRows: number; email: string };

interface LockedUserRow {
  email: string;
  account_status: string;
  deleted_at: Date | null;
}

function emptySummary(): PurgeSummary {
  return {
    candidates: 0,
    purged: 0,
    skipped: 0,
    failed: 0,
    r2Objects: 0,
    pauseRows: 0,
    anonymizedPaymentRows: 0,
  };
}

@Injectable()
export class AccountPurgeJob {
  private readonly logger = new Logger(AccountPurgeJob.name);
  private readonly purgeAfterDays: number;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly backoff: LoginBackoffService,
    config: ConfigService,
  ) {
    this.purgeAfterDays = resolvePurgeAfterDays(config.get<string>('ACCOUNT_PURGE_AFTER_DAYS'));
  }

  /** Daily, at night. A failure is logged, never thrown into the scheduler. */
  @Cron(CronExpression.EVERY_DAY_AT_3AM, { name: 'account-purge' })
  async handleCron(): Promise<void> {
    try {
      await this.run();
    } catch (error) {
      this.logger.error(`Account purge run failed: ${this.describe(error)}`);
    }
  }

  /**
   * One full run. Returns the counts (also logged). A concurrent call in the same process is a
   * no-op (another instance is covered by the row locks).
   */
  async run(now: Date = new Date()): Promise<PurgeSummary> {
    const summary = emptySummary();
    if (this.running) {
      this.logger.warn('Account purge already running, skipping this trigger');
      return summary;
    }
    this.running = true;
    try {
      const cutoff = purgeCutoff(now, this.purgeAfterDays);
      // Accounts that failed or were skipped stay in the table: do not pick them up again this run.
      const exclude: string[] = [];

      while (summary.candidates < PURGE_MAX_PER_RUN) {
        const batch = await this.prisma.user.findMany({
          where: {
            accountStatus: 'DELETED',
            deletedAt: { not: null, lte: cutoff },
            ...(exclude.length > 0 ? { id: { notIn: exclude } } : {}),
          },
          orderBy: { deletedAt: 'asc' },
          take: PURGE_BATCH_SIZE,
          select: { id: true },
        });
        if (batch.length === 0) break;

        for (const { id } of batch) {
          summary.candidates += 1;
          await this.purgeOne(id, cutoff, summary, exclude);
        }
      }
    } finally {
      this.running = false;
    }

    this.logger.log(
      `Account purge finished: ${summary.purged} purged, ${summary.skipped} skipped, ${summary.failed} failed ` +
        `(of ${summary.candidates}); ${summary.r2Objects} storage objects, ${summary.pauseRows} pause rows deleted, ` +
        `${summary.anonymizedPaymentRows} payment markers anonymised`,
    );
    return summary;
  }

  private async purgeOne(
    userId: string,
    cutoff: Date,
    summary: PurgeSummary,
    exclude: string[],
  ): Promise<void> {
    try {
      const outcome = await this.prisma.$transaction((tx) => this.purgeInTransaction(tx, userId, cutoff), {
        timeout: PURGE_TX_TIMEOUT_MS,
        maxWait: 10_000,
      });

      if (outcome.status === 'skipped') {
        summary.skipped += 1;
        exclude.push(userId);
        return;
      }
      summary.purged += 1;
      summary.r2Objects += outcome.r2Objects;
      summary.pauseRows += outcome.pauseRows;
      summary.anonymizedPaymentRows += outcome.anonymizedPaymentRows;
      await this.clearRedisState(userId, outcome.email);
    } catch (error) {
      summary.failed += 1;
      exclude.push(userId);
      this.logger.error(`Account purge failed for one account (will retry next run): ${this.describe(error)}`);
    }
  }

  private async purgeInTransaction(
    tx: Prisma.TransactionClient,
    userId: string,
    cutoff: Date,
  ): Promise<PurgeOutcome> {
    // Never build an R2 prefix from anything but a UUID
    if (!UUID_RE.test(userId)) {
      return { status: 'skipped' };
    }

    // Lock the row and RE-CHECK under the lock: a reactivation that committed in between wins.
    const rows = await tx.$queryRaw<LockedUserRow[]>`
      SELECT "email", "account_status"::text AS "account_status", "deleted_at"
      FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE SKIP LOCKED`;
    const row = rows[0];
    if (
      !row ||
      row.account_status !== 'DELETED' ||
      !row.deleted_at ||
      row.deleted_at.getTime() > cutoff.getTime()
    ) {
      return { status: 'skipped' };
    }

    // 1. Files first (idempotent; a failure rolls everything back and the account is retried)
    let r2Objects = 0;
    for (const folder of USER_STORAGE_PREFIXES) {
      r2Objects += await this.storage.deleteByPrefix(`${folder}/${userId}/`);
    }

    // 2. Rows no foreign key reaches
    await tx.soulIdChallenge.deleteMany({ where: { userId } });
    await tx.emailVerificationToken.deleteMany({ where: { userId } });
    await tx.passwordResetToken.deleteMany({ where: { userId } });
    await tx.dailyPicks.deleteMany({ where: { userId } });
    await tx.shadowProfile.deleteMany({ where: { userId } });
    await tx.referral.deleteMany({ where: { OR: [{ referrerId: userId }, { refereeId: userId }] } });
    await tx.voiceSession.deleteMany({ where: { OR: [{ user1Id: userId }, { user2Id: userId }] } });
    await tx.relationship.deleteMany({ where: { OR: [{ user1Id: userId }, { user2Id: userId }] } });

    // 3. Pause log goes; the one-grant / refund markers stay, anonymised
    const pause = await tx.paymentWebhookEvent.deleteMany({
      where: { id: { startsWith: `pause:${userId}:` } },
    });
    const anonymized = await tx.paymentWebhookEvent.updateMany({
      where: { appUserId: userId },
      data: { appUserId: null },
    });

    // 4. The user; ON DELETE CASCADE removes everything that has a foreign key
    await tx.user.delete({ where: { id: userId } });

    return {
      status: 'purged',
      r2Objects,
      pauseRows: pause.count,
      anonymizedPaymentRows: anonymized.count,
      email: row.email,
    };
  }

  /** Best effort: Redis being down must not undo a purge that already committed. */
  private async clearRedisState(userId: string, email: string): Promise<void> {
    try {
      await this.backoff.clearLoginState(email);
      await this.backoff.reset(DELETE_REAUTH_SCOPE, userId);
    } catch (error) {
      this.logger.warn(`Redis cleanup after purge failed (keys expire by themselves): ${this.describe(error)}`);
    }
  }

  /** Error class and Prisma/Node code only: messages can embed row values. */
  private describe(error: unknown): string {
    const code = (error as { code?: unknown } | null)?.code;
    const name = error instanceof Error ? error.name : typeof error;
    return typeof code === 'string' ? `${name} (${code})` : name;
  }
}
