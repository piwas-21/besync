/**
 * Account purge job - the hard delete after the grace period.
 *
 * A small stateful fake stands in for Prisma: users live in a map, `findMany` filters them like the
 * real query, `$transaction` runs the callback against a transaction client whose `user.delete`
 * removes the row. That lets the specs assert real outcomes (who is gone, who stays) instead of
 * just call counts.
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import { Logger } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { SCHEDULE_CRON_OPTIONS } from '@nestjs/schedule/dist/schedule.constants';
import {
  AccountPurgeJob,
  PURGE_BATCH_SIZE,
  PURGE_MAX_PER_RUN,
  USER_STORAGE_PREFIXES,
} from './account-purge.job';
import { CronLockService } from '../../../common/redis/cron-lock.service';
import { createDisconnectedRedisService } from '../../../common/redis/testing/mock-redis';
import { DELETE_REAUTH_SCOPE } from '../services/deletion-reauth.service';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-31T03:00:00.000Z');

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

interface FakeUser {
  id: string;
  email: string;
  accountStatus: 'ACTIVE' | 'DELETED' | 'SUSPENDED';
  deletedAt: Date | null;
  purgeStartedAt?: Date | null;
  /** simulates a row another instance is purging right now (FOR UPDATE SKIP LOCKED finds nothing) */
  locked?: boolean;
}

const deletedDaysAgo = (n: number, days: number, extra: Partial<FakeUser> = {}): FakeUser => ({
  id: uuid(n),
  email: `user${n}@example.com`,
  accountStatus: 'DELETED',
  deletedAt: new Date(NOW.getTime() - days * DAY),
  ...extra,
});

function createHarness(initial: FakeUser[], env: Record<string, string> = {}) {
  const users = new Map(initial.map((u) => [u.id, { ...u }]));
  const deletedLog: string[] = [];
  const calls: string[] = [];
  const state = { inTx: false, txCount: 0 };

  const model = (name: string) => ({
    deleteMany: jest.fn(async () => {
      calls.push(name);
      return { count: name === 'paymentWebhookEvent' ? 2 : 0 };
    }),
    updateMany: jest.fn(async () => ({ count: 3 })),
  });

  const tx = {
    $queryRaw: jest.fn(async (_strings: TemplateStringsArray, id: string) => {
      const user = users.get(id);
      if (!user || user.locked) return [];
      return [
        {
          email: user.email,
          account_status: user.accountStatus,
          deleted_at: user.deletedAt,
          purge_started_at: user.purgeStartedAt ?? null,
        },
      ];
    }),
    soulIdChallenge: model('soulIdChallenge'),
    emailVerificationToken: model('emailVerificationToken'),
    passwordResetToken: model('passwordResetToken'),
    dailyPicks: model('dailyPicks'),
    shadowProfile: model('shadowProfile'),
    referral: model('referral'),
    voiceSession: model('voiceSession'),
    relationship: model('relationship'),
    paymentWebhookEvent: model('paymentWebhookEvent'),
    user: {
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: { purgeStartedAt: Date } }) => {
          calls.push('user.update');
          users.get(where.id)!.purgeStartedAt = data.purgeStartedAt;
        }
      ),
      delete: jest.fn(async ({ where }: { where: { id: string } }) => {
        calls.push('user.delete');
        users.delete(where.id);
        deletedLog.push(where.id);
      }),
    },
  };

  const prisma = {
    user: {
      findMany: jest.fn(async (args: any) => {
        const cutoff: Date = args.where.OR[0].deletedAt.lte;
        const resumable: boolean = Boolean(args.where.OR[1]?.purgeStartedAt);
        const excluded: string[] = args.where.id?.notIn ?? [];
        return [...users.values()]
          .filter(
            (u) =>
              u.accountStatus === args.where.accountStatus &&
              u.deletedAt !== null &&
              (u.deletedAt.getTime() <= cutoff.getTime() ||
                (resumable && Boolean(u.purgeStartedAt))) &&
              !excluded.includes(u.id)
          )
          .sort((a, b) => a.deletedAt!.getTime() - b.deletedAt!.getTime())
          .slice(0, args.take)
          .map((u) => ({ id: u.id }));
      }),
    },
    $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<unknown>) => {
      state.inTx = true;
      state.txCount += 1;
      try {
        return await fn(tx);
      } finally {
        state.inTx = false;
      }
    }),
  };

  /** Records whether a DB transaction was open when R2 was called. */
  const r2InTx: boolean[] = [];
  const storage = {
    deleteByPrefix: jest.fn<Promise<number>, [string]>(async () => {
      r2InTx.push(state.inTx);
      return 2;
    }),
  };
  const backoff = {
    clearLoginState: jest.fn(async () => undefined),
    reset: jest.fn(async () => undefined),
  };
  const config = { get: (key: string) => env[key] };
  const cronLock = new CronLockService(createDisconnectedRedisService());

  const job = new AccountPurgeJob(
    prisma as never,
    storage as never,
    backoff as never,
    config as never,
    cronLock
  );
  return { job, cronLock, users, prisma, tx, storage, backoff, deletedLog, calls, state, r2InTx };
}

describe('AccountPurgeJob', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  describe('which accounts are purged', () => {
    it('purges accounts soft-deleted more than 30 days ago (default grace period)', async () => {
      const h = createHarness([deletedDaysAgo(1, 31)]);

      const summary = await h.job.run(NOW);

      expect(summary).toMatchObject({ candidates: 1, purged: 1, skipped: 0, failed: 0 });
      expect(h.users.has(uuid(1))).toBe(false);
    });

    it('keeps an account deleted 29 days ago (still inside the grace period)', async () => {
      const h = createHarness([deletedDaysAgo(1, 29)]);

      const summary = await h.job.run(NOW);

      expect(summary.candidates).toBe(0);
      expect(h.users.has(uuid(1))).toBe(true);
      expect(h.storage.deleteByPrefix).not.toHaveBeenCalled();
    });

    it('purges exactly at the boundary, not a second earlier', async () => {
      const atBoundary = deletedDaysAgo(1, 30);
      const justInside = {
        ...deletedDaysAgo(2, 30),
        deletedAt: new Date(NOW.getTime() - 30 * DAY + 1000),
      };
      const h = createHarness([atBoundary, justInside]);

      await h.job.run(NOW);

      expect(h.users.has(uuid(1))).toBe(false);
      expect(h.users.has(uuid(2))).toBe(true);
    });

    it('never touches ACTIVE or SUSPENDED accounts, even with an old deletedAt', async () => {
      const h = createHarness([
        { id: uuid(1), email: 'a@x.io', accountStatus: 'ACTIVE', deletedAt: null },
        {
          id: uuid(2),
          email: 'b@x.io',
          accountStatus: 'ACTIVE',
          deletedAt: new Date(NOW.getTime() - 90 * DAY),
        },
        {
          id: uuid(3),
          email: 'c@x.io',
          accountStatus: 'SUSPENDED',
          deletedAt: new Date(NOW.getTime() - 90 * DAY),
        },
      ]);

      const summary = await h.job.run(NOW);

      expect(summary.candidates).toBe(0);
      expect(h.users.size).toBe(3);
    });

    it('honours ACCOUNT_PURGE_AFTER_DAYS', async () => {
      const h = createHarness([deletedDaysAgo(1, 8), deletedDaysAgo(2, 6)], {
        ACCOUNT_PURGE_AFTER_DAYS: '7',
      });

      await h.job.run(NOW);

      expect(h.users.has(uuid(1))).toBe(false);
      expect(h.users.has(uuid(2))).toBe(true);
    });

    it('still picks up a half-purged account after ACCOUNT_PURGE_AFTER_DAYS was raised past its age', async () => {
      const h = createHarness(
        [
          deletedDaysAgo(1, 45, { purgeStartedAt: new Date(NOW.getTime() - 2 * DAY) }),
          deletedDaysAgo(2, 45), // never claimed: stays inside the raised grace period
        ],
        { ACCOUNT_PURGE_AFTER_DAYS: '90' }
      );

      const summary = await h.job.run(NOW);

      expect(summary).toMatchObject({ candidates: 1, purged: 1, failed: 0 });
      expect(h.users.has(uuid(1))).toBe(false);
      expect(h.users.has(uuid(2))).toBe(true);
    });

    it('refuses to start with an invalid ACCOUNT_PURGE_AFTER_DAYS (a typo must not purge early)', () => {
      expect(() => createHarness([], { ACCOUNT_PURGE_AFTER_DAYS: '0' })).toThrow(
        /ACCOUNT_PURGE_AFTER_DAYS/
      );
      expect(() => createHarness([], { ACCOUNT_PURGE_AFTER_DAYS: 'soon' })).toThrow(
        /ACCOUNT_PURGE_AFTER_DAYS/
      );
    });
  });

  describe('reactivation within the grace period keeps working', () => {
    it('does not purge an account that was reactivated between listing and purging (re-check under the row lock)', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);
      // reactivated after the candidate list was read, before the lock is taken
      h.prisma.user.findMany.mockImplementationOnce(async () => {
        h.users.get(uuid(1))!.accountStatus = 'ACTIVE';
        h.users.get(uuid(1))!.deletedAt = null;
        return [{ id: uuid(1) }];
      });

      const summary = await h.job.run(NOW);

      expect(summary).toMatchObject({ candidates: 1, purged: 0, skipped: 1 });
      expect(h.users.has(uuid(1))).toBe(true);
      expect(h.storage.deleteByPrefix).not.toHaveBeenCalled(); // no file was touched
      expect(h.tx.user.delete).not.toHaveBeenCalled();
    });

    it('re-checks the cutoff under the lock too (deleted again after a reactivation)', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);
      h.prisma.user.findMany.mockImplementationOnce(async () => {
        // support reactivated, the user deleted again 1 day ago
        h.users.get(uuid(1))!.deletedAt = new Date(NOW.getTime() - DAY);
        return [{ id: uuid(1) }];
      });

      const summary = await h.job.run(NOW);

      expect(summary.skipped).toBe(1);
      expect(h.users.has(uuid(1))).toBe(true);
    });

    it('skips an account another instance holds the lock on (never purged twice)', async () => {
      const h = createHarness([deletedDaysAgo(1, 45, { locked: true }), deletedDaysAgo(2, 45)]);

      const summary = await h.job.run(NOW);

      expect(summary).toMatchObject({ candidates: 2, purged: 1, skipped: 1 });
      expect(h.users.has(uuid(1))).toBe(true);
      expect(h.users.has(uuid(2))).toBe(false);
    });

    it('takes the row lock with FOR UPDATE SKIP LOCKED', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);

      await h.job.run(NOW);

      const sql = ((h.tx.$queryRaw.mock.calls[0] as unknown[])[0] as string[]).join('?');
      expect(sql).toMatch(/FOR UPDATE SKIP LOCKED/);
    });
  });

  describe('what is erased', () => {
    it("deletes the user's R2 objects under photos/, staging/, voice/ and verification/", async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);

      const summary = await h.job.run(NOW);

      expect(USER_STORAGE_PREFIXES).toEqual(['photos', 'staging', 'voice', 'verification']);
      expect(h.storage.deleteByPrefix.mock.calls.map((c) => c[0])).toEqual([
        `photos/${uuid(1)}/`,
        `staging/${uuid(1)}/`,
        `voice/${uuid(1)}/`,
        `verification/${uuid(1)}/`,
      ]);
      expect(summary.r2Objects).toBe(8);
    });

    it('claims the account, THEN empties R2, THEN deletes the user row', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);
      const order: string[] = [];
      h.tx.user.update.mockImplementation(async ({ where, data }: any) => {
        order.push('claim');
        h.users.get(where.id)!.purgeStartedAt = data.purgeStartedAt;
      });
      h.storage.deleteByPrefix.mockImplementation(async () => {
        order.push('r2');
        return 0;
      });
      h.tx.user.delete.mockImplementation(async ({ where }: { where: { id: string } }) => {
        order.push('user.delete');
        h.users.delete(where.id);
      });

      await h.job.run(NOW);

      expect(order).toEqual(['claim', 'r2', 'r2', 'r2', 'r2', 'user.delete']);
    });

    it('runs the R2 deletion OUTSIDE any database transaction (none held open across R2)', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);

      await h.job.run(NOW);

      expect(h.r2InTx).toEqual([false, false, false, false]);
      expect(h.state.txCount).toBe(2); // one short transaction before R2, one after
    });

    it('stamps purge_started_at (the point of no return for reactivation) with the run time', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);
      h.storage.deleteByPrefix.mockRejectedValueOnce(new Error('R2 unavailable')); // keep the row

      await h.job.run(NOW);

      expect(h.tx.user.update).toHaveBeenCalledWith({
        where: { id: uuid(1) },
        data: { purgeStartedAt: NOW },
      });
      expect(h.users.get(uuid(1))!.purgeStartedAt).toEqual(NOW);
    });

    it('deletes the rows no foreign key reaches (they do not cascade)', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);

      await h.job.run(NOW);

      expect(h.tx.soulIdChallenge.deleteMany).toHaveBeenCalledWith({ where: { userId: uuid(1) } });
      expect(h.tx.emailVerificationToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: uuid(1) },
      });
      expect(h.tx.passwordResetToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: uuid(1) },
      });
      expect(h.tx.dailyPicks.deleteMany).toHaveBeenCalledWith({ where: { userId: uuid(1) } });
      expect(h.tx.shadowProfile.deleteMany).toHaveBeenCalledWith({ where: { userId: uuid(1) } });
      expect(h.tx.referral.deleteMany).toHaveBeenCalledWith({
        where: { OR: [{ referrerId: uuid(1) }, { refereeId: uuid(1) }] },
      });
      expect(h.tx.voiceSession.deleteMany).toHaveBeenCalledWith({
        where: { OR: [{ user1Id: uuid(1) }, { user2Id: uuid(1) }] },
      });
      expect(h.tx.relationship.deleteMany).toHaveBeenCalledWith({
        where: { OR: [{ user1Id: uuid(1) }, { user2Id: uuid(1) }] },
      });
    });

    it('deletes the user row (the DB cascades take profile, photos, vault, messages, subscriptions, tokens...)', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);

      await h.job.run(NOW);

      expect(h.tx.user.delete).toHaveBeenCalledWith({ where: { id: uuid(1) } });
    });

    it('erases the retained Vault and the saved filter settings with the user (T-222: cascade)', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);

      await h.job.run(NOW);

      expect(h.tx.user.delete).toHaveBeenCalledTimes(1);
      const schema = readFileSync(join(__dirname, '../../../../prisma/schema.prisma'), 'utf8');
      const modelBody = (name: string) =>
        schema.match(
          new RegExp(String.raw`model ${name} \{[\s\S]*?
\}`)
        )![0];
      // the encrypted Vault is kept for a grace period, so it must go with the account
      expect(modelBody('Vault')).toMatch(
        /fields: \[userId\], references: \[id\], onDelete: Cascade/
      );
      expect(modelBody('DiscoveryFilterSettings')).toMatch(/onDelete: Cascade/);
    });

    it('erases religion/politics and their consent history with the user (T-114: cascade, no separate delete)', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);

      await h.job.run(NOW);

      // The special-category columns live on Profile and the consent history in ConsentRecord:
      // both rows are removed by the database cascade of the single user.delete, so the purge
      // needs (and has) no extra statement for them.
      expect(h.tx.user.delete).toHaveBeenCalledTimes(1);
      const schema = readFileSync(join(__dirname, '../../../../prisma/schema.prisma'), 'utf8');
      const modelBody = (name: string) =>
        schema.match(new RegExp(String.raw`model ${name} \{[\s\S]*?\n\}`))![0];
      expect(modelBody('Profile')).toMatch(/religion\s+Religion\?/);
      expect(modelBody('Profile')).toMatch(/politics\s+Politics\?/);
      expect(modelBody('Profile')).toMatch(
        /fields: \[userId\], references: \[id\], onDelete: Cascade/
      );
      expect(modelBody('ConsentRecord')).toMatch(/onDelete: Cascade/);
    });

    it('finishes in a SHORT transaction that re-checks the status: an account flipped meanwhile is not deleted', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);
      h.storage.deleteByPrefix.mockImplementation(async () => {
        // the account was flipped back while the files were being deleted
        h.users.get(uuid(1))!.accountStatus = 'ACTIVE';
        return 0;
      });

      const summary = await h.job.run(NOW);

      expect(summary).toMatchObject({ purged: 0, skipped: 1, failed: 0 });
      expect(h.users.has(uuid(1))).toBe(true);
      expect(h.tx.user.delete).not.toHaveBeenCalled();
      expect(h.backoff.clearLoginState).not.toHaveBeenCalled();
    });

    it('resumes an account whose purge already started (an earlier run died after the claim)', async () => {
      const h = createHarness([
        deletedDaysAgo(1, 45, { purgeStartedAt: new Date(NOW.getTime() - DAY) }),
      ]);

      const summary = await h.job.run(NOW);

      expect(summary).toMatchObject({ purged: 1, failed: 0 });
      expect(h.tx.user.update).not.toHaveBeenCalled(); // the first stamp is kept
      expect(h.users.has(uuid(1))).toBe(false);
    });
  });

  describe('payment ledger (payment_webhook_events)', () => {
    it('deletes pause:<userId>:* rows by id prefix', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);

      const summary = await h.job.run(NOW);

      expect(h.tx.paymentWebhookEvent.deleteMany).toHaveBeenCalledWith({
        where: { id: { startsWith: `pause:${uuid(1)}:` } },
      });
      expect(summary.pauseRows).toBe(2);
    });

    it('KEEPS txn:/txnh:/refund:/refundh: markers and only nulls their app_user_id (never deletes them)', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);

      const summary = await h.job.run(NOW);

      expect(h.tx.paymentWebhookEvent.updateMany).toHaveBeenCalledWith({
        where: { appUserId: uuid(1) },
        data: { appUserId: null },
      });
      // the ONLY delete on this table is the pause log, scoped to this user's pause ids
      expect(h.tx.paymentWebhookEvent.deleteMany).toHaveBeenCalledTimes(1);
      const deleteWhere = (h.tx.paymentWebhookEvent.deleteMany.mock.calls[0] as any[])[0].where;
      expect(JSON.stringify(deleteWhere)).not.toMatch(/txn|refund/);
      expect(summary.anonymizedPaymentRows).toBe(3);
    });

    it('deletes pause rows BEFORE anonymising, so no pause row survives with a null user', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);
      const order: string[] = [];
      h.tx.paymentWebhookEvent.deleteMany.mockImplementation(async () => {
        order.push('delete pause');
        return { count: 1 };
      });
      h.tx.paymentWebhookEvent.updateMany.mockImplementation(async () => {
        order.push('anonymise');
        return { count: 1 };
      });

      await h.job.run(NOW);

      expect(order).toEqual(['delete pause', 'anonymise']);
    });
  });

  describe('Redis', () => {
    it('clears the login lockout state of the email and the deletion-proof lockout after the commit', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);

      await h.job.run(NOW);

      expect(h.backoff.clearLoginState).toHaveBeenCalledWith('user1@example.com');
      expect(h.backoff.reset).toHaveBeenCalledWith(DELETE_REAUTH_SCOPE, uuid(1));
    });

    it('a Redis outage does not undo or fail the purge', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);
      h.backoff.clearLoginState.mockRejectedValue(new Error('redis down'));

      const summary = await h.job.run(NOW);

      expect(summary).toMatchObject({ purged: 1, failed: 0 });
      expect(h.users.has(uuid(1))).toBe(false);
    });

    it('does not touch Redis for an account that was skipped', async () => {
      const h = createHarness([deletedDaysAgo(1, 45, { locked: true })]);

      await h.job.run(NOW);

      expect(h.backoff.clearLoginState).not.toHaveBeenCalled();
    });
  });

  describe('idempotent and safe to re-run', () => {
    it('a second run right after the first finds nothing and does nothing', async () => {
      const h = createHarness([deletedDaysAgo(1, 45), deletedDaysAgo(2, 50)]);

      await h.job.run(NOW);
      h.storage.deleteByPrefix.mockClear();
      h.prisma.$transaction.mockClear();
      const second = await h.job.run(NOW);

      expect(second).toMatchObject({ candidates: 0, purged: 0, failed: 0 });
      expect(h.storage.deleteByPrefix).not.toHaveBeenCalled();
      expect(h.prisma.$transaction).not.toHaveBeenCalled();
    });

    it('an account whose R2 delete failed keeps its rows and its stamp, and is retried by the next run', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);
      h.storage.deleteByPrefix.mockRejectedValueOnce(new Error('R2 unavailable'));

      const first = await h.job.run(NOW);

      expect(first).toMatchObject({ purged: 0, failed: 1 });
      expect(h.users.has(uuid(1))).toBe(true);
      expect(h.users.get(uuid(1))!.purgeStartedAt).toEqual(NOW); // claimed: reactivation is now refused
      expect(h.tx.user.delete).not.toHaveBeenCalled();
      expect(h.backoff.clearLoginState).not.toHaveBeenCalled();

      const second = await h.job.run(new Date(NOW.getTime() + DAY));

      expect(second).toMatchObject({ purged: 1, failed: 0 });
      expect(h.users.has(uuid(1))).toBe(false);
    });

    it('a failing account does not stop the others, and is not retried within the same run', async () => {
      const h = createHarness([
        deletedDaysAgo(1, 60),
        deletedDaysAgo(2, 50),
        deletedDaysAgo(3, 40),
      ]);
      h.tx.user.delete.mockImplementation(async ({ where }: { where: { id: string } }) => {
        if (where.id === uuid(1)) throw new Error('constraint');
        h.users.delete(where.id);
      });

      const summary = await h.job.run(NOW);

      expect(summary).toMatchObject({ candidates: 3, purged: 2, failed: 1 });
      expect(h.users.has(uuid(1))).toBe(true);
      expect(h.users.has(uuid(2))).toBe(false);
      expect(h.users.has(uuid(3))).toBe(false);
    });

    it('ignores a non-UUID id (an R2 prefix is only ever built from a UUID)', async () => {
      const h = createHarness([{ ...deletedDaysAgo(1, 45), id: '../photos' }]);

      const summary = await h.job.run(NOW);

      expect(summary).toMatchObject({ candidates: 1, purged: 0, skipped: 1 });
      expect(h.storage.deleteByPrefix).not.toHaveBeenCalled();
    });

    it('a second run while one is in flight is a no-op', async () => {
      const h = createHarness([deletedDaysAgo(1, 45)]);
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      h.storage.deleteByPrefix.mockImplementation(async () => {
        await gate;
        return 0;
      });

      const first = h.job.run(NOW);
      await new Promise((resolve) => setImmediate(resolve));
      const overlapping = await h.job.run(NOW);
      release();
      const result = await first;

      expect(overlapping.candidates).toBe(0);
      expect(result.purged).toBe(1);
    });
  });

  describe('batching', () => {
    it('works through more accounts than one batch holds', async () => {
      const total = PURGE_BATCH_SIZE * 2 + 5;
      const h = createHarness(Array.from({ length: total }, (_, i) => deletedDaysAgo(i + 1, 40)));

      const summary = await h.job.run(NOW);

      expect(summary).toMatchObject({ candidates: total, purged: total, failed: 0 });
      expect(h.users.size).toBe(0);
      expect(h.prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: PURGE_BATCH_SIZE })
      );
      // 3 batches with work + 1 empty listing that ends the run
      expect(h.prisma.user.findMany).toHaveBeenCalledTimes(4);
    });

    it('stops at the per-run cap and leaves the rest for the next run', async () => {
      expect(PURGE_MAX_PER_RUN).toBe(1000);
      const h = createHarness(
        Array.from({ length: PURGE_MAX_PER_RUN + 10 }, (_, i) => deletedDaysAgo(i + 1, 40))
      );

      const summary = await h.job.run(NOW);

      expect(summary.purged).toBe(PURGE_MAX_PER_RUN);
      expect(h.users.size).toBe(10);
    });
  });

  describe('cron entry point and logging', () => {
    it('handleCron never throws into the scheduler', async () => {
      const h = createHarness([]);
      h.prisma.user.findMany.mockRejectedValue(new Error('db down'));

      await expect(h.job.handleCron()).resolves.toBeUndefined();
    });

    it('skips the run when another instance holds the lock, and logs it', async () => {
      const logSpy = jest.spyOn(Logger.prototype, 'log');
      const h = createHarness([deletedDaysAgo(1, 45)]);
      const held = await h.cronLock.acquire('account-purge');

      await h.job.handleCron();

      expect(h.users.size).toBe(1);
      expect(h.prisma.user.findMany).not.toHaveBeenCalled();
      expect(logSpy).toHaveBeenCalledWith(expect.stringMatching(/skipped.*another instance/));
      await h.cronLock.release(held!);
    });

    it('takes the lock for the run and holds it briefly afterwards so a late replica skips', async () => {
      // handleCron uses the real clock, so the account must be long past any grace period
      const h = createHarness([deletedDaysAgo(1, 45, { deletedAt: new Date('2020-01-01') })]);

      await h.job.handleCron();

      expect(h.users.size).toBe(0);
      await expect(h.cronLock.acquire('account-purge')).resolves.toBeNull();
    });

    it('releases the lock when the run fails', async () => {
      const h = createHarness([]);
      h.prisma.user.findMany.mockRejectedValue(new Error('db down'));

      await h.job.handleCron();

      await expect(h.cronLock.acquire('account-purge')).resolves.not.toBeNull();
    });

    it('is registered as a daily job (03:00)', () => {
      const options = Reflect.getMetadata(
        SCHEDULE_CRON_OPTIONS,
        AccountPurgeJob.prototype.handleCron
      );
      expect(options).toMatchObject({
        cronTime: CronExpression.EVERY_DAY_AT_3AM,
        name: 'account-purge',
      });
    });

    it('logs counts only: no user id, email or file name appears in any log line', async () => {
      const logSpy = jest.spyOn(Logger.prototype, 'log');
      const warnSpy = jest.spyOn(Logger.prototype, 'warn');
      const errorSpy = jest.spyOn(Logger.prototype, 'error');
      const h = createHarness([deletedDaysAgo(1, 45), deletedDaysAgo(2, 45)]);
      h.storage.deleteByPrefix.mockImplementation(async (prefix: string) => {
        if (prefix.includes(uuid(2)))
          throw Object.assign(new Error(`cannot delete ${prefix} of user2@example.com`), {
            code: 'X1',
          });
        return 1;
      });

      await h.job.run(NOW);

      const lines = [...logSpy.mock.calls, ...warnSpy.mock.calls, ...errorSpy.mock.calls].map((c) =>
        String(c[0])
      );
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        expect(line).not.toContain(uuid(1));
        expect(line).not.toContain(uuid(2));
        expect(line).not.toMatch(/@example\.com/);
        expect(line).not.toMatch(/photos\/|staging\/|voice\//);
      }
      expect(lines.some((l) => /1 purged/.test(l) && /1 failed/.test(l))).toBe(true);
    });
  });
});
