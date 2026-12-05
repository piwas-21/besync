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
 * Each account goes through three steps (no database transaction is ever held open across R2):
 *  A. SHORT transaction: lock the user row (`FOR UPDATE SKIP LOCKED`), RE-CHECK status DELETED and
 *     the cutoff under the lock, and stamp `purge_started_at`. From this commit on reactivation is
 *     refused (GdprService.reactivateAccount) and the purge can only be resumed, never undone.
 *  B. R2 objects are emptied (idempotent, no transaction). A failure leaves the row stamped and the
 *     account is simply retried by the next run; the row that lets us find the files is never
 *     deleted before them.
 *  C. SHORT transaction: lock again, re-check status DELETED and the stamp, delete the non-FK rows
 *     and the pause log, anonymise the payment markers, delete the user (the rest cascades).
 *
 * Safety properties:
 *  - Idempotent and safe to re-run: deleting nothing succeeds, a crashed run resumes next day.
 *  - Two instances never purge the same account (SKIP LOCKED); one that finds the row locked skips it.
 *  - Processed in batches; a failing account never stops the others.
 *  - Logs counts only: no user id, email, object key or prefix reaches any log line (the storage
 *    service logs counts too), see account-purge.logging.spec.ts.
 *
 * @module Identity/Gdpr
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { CronLockService } from '../../../common/redis/cron-lock.service';
import { LoginBackoffService } from '../../../common/redis/login-backoff.service';
import { StorageService } from '../../../common/storage/storage.service';
import { purgeCutoff, resolvePurgeAfterDays } from '../config/account-purge-config';
import { DELETE_REAUTH_SCOPE } from '../services/deletion-reauth.service';
import {
  PURGE_BATCH_SIZE,
  PURGE_MAX_PER_RUN,
  PurgeSummary,
  TX_OPTIONS,
  UUID_RE,
  USER_STORAGE_PREFIXES,
  beginPurge,
  describePurgeError,
  emptySummary,
  finishPurge,
} from './account-purge.steps';
import { inSequence } from '../../../common/async/in-sequence';

export { PURGE_BATCH_SIZE, PURGE_MAX_PER_RUN, USER_STORAGE_PREFIXES } from './account-purge.steps';
export type { PurgeSummary } from './account-purge.steps';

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
    private readonly cronLock: CronLockService
  ) {
    this.purgeAfterDays = resolvePurgeAfterDays(config.get<string>('ACCOUNT_PURGE_AFTER_DAYS'));
  }

  /**
   * Daily, at night. Runs on one instance only: the others find the Redis lease held and skip.
   * A failure is logged, never thrown into the scheduler.
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM, { name: 'account-purge' })
  async handleCron(): Promise<void> {
    try {
      const outcome = await this.cronLock.runExclusive('account-purge', () => this.run());
      if (!outcome.acquired) {
        this.logger.log('Account purge skipped: another instance holds the lock');
      }
    } catch (error) {
      this.logger.error(`Account purge run failed: ${describePurgeError(error)}`);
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
      await this.purgeBatches(now, cutoff, summary, []);
    } finally {
      this.running = false;
    }

    this.logger.log(
      `Account purge finished: ${summary.purged} purged, ${summary.skipped} skipped, ${summary.failed} failed ` +
        `(of ${summary.candidates}); ${summary.r2Objects} storage objects, ${summary.pauseRows} pause rows deleted, ` +
        `${summary.anonymizedPaymentRows} payment markers anonymised`
    );
    return summary;
  }

  /**
   * Purges the next batch, then calls itself for the one after it. Strictly serial: each query
   * depends on what the previous batch deleted and on `exclude`.
   * `exclude` collects accounts that failed or were skipped: they stay in the table and must not be
   * picked up again this run.
   */
  private async purgeBatches(
    now: Date,
    cutoff: Date,
    summary: PurgeSummary,
    exclude: string[]
  ): Promise<void> {
    if (summary.candidates >= PURGE_MAX_PER_RUN) return;

    const batch = await this.prisma.user.findMany({
      where: {
        accountStatus: 'DELETED',
        deletedAt: { not: null },
        // Past the grace period, OR already claimed: a purge that started must be resumed even
        // when ACCOUNT_PURGE_AFTER_DAYS was raised since (beginPurge resumes whatever the clock says).
        OR: [{ deletedAt: { lte: cutoff } }, { purgeStartedAt: { not: null } }],
        ...(exclude.length > 0 ? { id: { notIn: exclude } } : {}),
      },
      orderBy: { deletedAt: 'asc' },
      take: PURGE_BATCH_SIZE,
      select: { id: true },
    });
    if (batch.length === 0) return;

    // One account at a time: a purge run must stay a light background load
    await inSequence(batch, ({ id }) => {
      summary.candidates += 1;
      return this.purgeOne(id, now, cutoff, summary, exclude);
    });
    return this.purgeBatches(now, cutoff, summary, exclude);
  }

  private async purgeOne(
    userId: string,
    now: Date,
    cutoff: Date,
    summary: PurgeSummary,
    exclude: string[]
  ): Promise<void> {
    // Never build an R2 prefix from anything but a UUID
    if (!UUID_RE.test(userId)) {
      summary.skipped += 1;
      exclude.push(userId);
      return;
    }

    try {
      // A. claim the account (short transaction)
      const begun = await this.prisma.$transaction(
        (tx) => beginPurge(tx, userId, now, cutoff),
        TX_OPTIONS
      );
      if (begun.status === 'skipped') {
        summary.skipped += 1;
        exclude.push(userId);
        return;
      }

      // B. files, outside any transaction
      let r2Objects = 0;
      await inSequence(USER_STORAGE_PREFIXES, async (folder) => {
        const deleted = await this.storage.deleteByPrefix(`${folder}/${userId}/`);
        r2Objects += deleted;
      });

      // C. rows (short transaction)
      const finished = await this.prisma.$transaction((tx) => finishPurge(tx, userId), TX_OPTIONS);
      if (finished.status === 'skipped') {
        summary.skipped += 1;
        exclude.push(userId);
        return;
      }

      summary.purged += 1;
      summary.r2Objects += r2Objects;
      summary.pauseRows += finished.pauseRows;
      summary.anonymizedPaymentRows += finished.anonymizedPaymentRows;
      await this.clearRedisState(userId, begun.email);
    } catch (error) {
      summary.failed += 1;
      exclude.push(userId);
      this.logger.error(
        `Account purge failed for one account (will retry next run): ${describePurgeError(error)}`
      );
    }
  }

  /** Best effort: Redis being down must not undo a purge that already committed. */
  private async clearRedisState(userId: string, email: string): Promise<void> {
    try {
      await this.backoff.clearLoginState(email);
      await this.backoff.reset(DELETE_REAUTH_SCOPE, userId);
    } catch (error) {
      this.logger.warn(
        `Redis cleanup after purge failed (keys expire by themselves): ${describePurgeError(error)}`
      );
    }
  }
}
