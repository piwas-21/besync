/**
 * The purge must not leak user ids or object keys into ANY log line, at any level.
 *
 * Uses the REAL StorageService (S3 client mocked) together with the real job, because the keys and
 * prefixes (`photos/<userId>/...`) are logged by the storage layer, not by the job.
 */

import { Logger } from '@nestjs/common';
import { StorageService } from '../../../common/storage/storage.service';
import { CronLockService } from '../../../common/redis/cron-lock.service';
import { createDisconnectedRedisService } from '../../../common/redis/testing/mock-redis';
import { AccountPurgeJob } from './account-purge.job';

jest.mock('@aws-sdk/client-s3', () => {
  const command = (kind: string) =>
    jest.fn().mockImplementation(function (this: Record<string, unknown>, input: unknown) {
      this.kind = kind;
      this.input = input;
    });
  return {
    S3Client: jest.fn().mockImplementation(() => ({ send: jest.fn() })),
    PutObjectCommand: command('put'),
    GetObjectCommand: command('get'),
    DeleteObjectCommand: command('delete'),
    CopyObjectCommand: command('copy'),
    HeadObjectCommand: command('head'),
    ListObjectsV2Command: command('list'),
  };
});
jest.mock('@aws-sdk/s3-request-presigner', () => ({ getSignedUrl: jest.fn() }));

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-31T03:00:00.000Z');
const USER_ID = '12345678-aaaa-4bbb-8ccc-123456789abc';
const EMAIL = 'someone@example.com';

const LEVELS = ['log', 'debug', 'verbose', 'warn', 'error', 'fatal'] as const;

function build(
  sendImpl: (command: { kind: string; input: { Prefix?: string; Key?: string } }) => unknown
) {
  const storage = new StorageService({
    get: (key: string, fallback?: string) =>
      ({
        R2_ACCOUNT_ID: 'acc',
        R2_ACCESS_KEY_ID: 'k',
        R2_SECRET_ACCESS_KEY: 's',
        R2_BUCKET_NAME: 'bucket',
      })[key] ?? fallback,
  } as never);
  storage.onModuleInit();
  (storage as unknown as { client: { send: jest.Mock } }).client.send.mockImplementation(
    async (c: never) => sendImpl(c)
  );

  const users = new Map([
    [
      USER_ID,
      {
        accountStatus: 'DELETED',
        deletedAt: new Date(NOW.getTime() - 45 * DAY),
        purgeStartedAt: null as Date | null,
      },
    ],
  ]);
  const tx = {
    $queryRaw: jest.fn(async () => {
      const u = users.get(USER_ID);
      return u
        ? [
            {
              email: EMAIL,
              account_status: u.accountStatus,
              deleted_at: u.deletedAt,
              purge_started_at: u.purgeStartedAt,
            },
          ]
        : [];
    }),
    soulIdChallenge: { deleteMany: jest.fn() },
    emailVerificationToken: { deleteMany: jest.fn() },
    passwordResetToken: { deleteMany: jest.fn() },
    dailyPicks: { deleteMany: jest.fn() },
    shadowProfile: { deleteMany: jest.fn() },
    referral: { deleteMany: jest.fn() },
    voiceSession: { deleteMany: jest.fn() },
    relationship: { deleteMany: jest.fn() },
    paymentWebhookEvent: {
      deleteMany: jest.fn(async () => ({ count: 1 })),
      updateMany: jest.fn(async () => ({ count: 1 })),
    },
    user: {
      update: jest.fn(async ({ data }: { data: { purgeStartedAt: Date } }) => {
        users.get(USER_ID)!.purgeStartedAt = data.purgeStartedAt;
      }),
      delete: jest.fn(async () => {
        users.delete(USER_ID);
      }),
    },
  };
  const prisma = {
    user: {
      findMany: jest.fn(async (args: { where: { id?: { notIn: string[] } } }) =>
        users.has(USER_ID) && !args.where.id?.notIn.includes(USER_ID) ? [{ id: USER_ID }] : []
      ),
    },
    $transaction: jest.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  const backoff = { clearLoginState: jest.fn(), reset: jest.fn() };
  const job = new AccountPurgeJob(
    prisma as never,
    storage,
    backoff as never,
    { get: () => undefined } as never,
    new CronLockService(createDisconnectedRedisService())
  );
  return { job, users };
}

describe('account purge logging (no user id, email, key or prefix in any log line)', () => {
  let lines: string[];

  beforeEach(() => {
    lines = [];
    for (const level of LEVELS) {
      jest.spyOn(Logger.prototype, level).mockImplementation((...args: unknown[]) => {
        lines.push(
          args
            .map((a) => (a instanceof Error ? `${a.message} ${a.stack ?? ''}` : String(a)))
            .join(' ')
        );
      });
    }
  });
  afterEach(() => jest.restoreAllMocks());

  const expectClean = () => {
    expect(lines.length).toBeGreaterThan(0); // the run logged something, and all of it is checked
    for (const line of lines) {
      expect(line).not.toContain(USER_ID);
      expect(line).not.toContain('12345678-aaaa');
      expect(line).not.toContain(EMAIL);
      expect(line).not.toMatch(/(photos|staging|voice|verification)\//);
      expect(line).not.toMatch(/\.(jpg|png|m4a)/);
    }
  };

  it('a successful purge logs counts only (storage service included, even at debug level)', async () => {
    const deletedKeys: string[] = [];
    const { job, users } = build((command) => {
      if (command.kind === 'list') {
        const prefix = command.input.Prefix as string;
        // one object per prefix, then nothing left
        return { Contents: [{ Key: `${prefix}file.jpg`, Size: 10 }] };
      }
      if (command.kind === 'delete') deletedKeys.push(command.input.Key as string);
      return {};
    });

    const summary = await job.run(NOW);

    expect(summary).toMatchObject({ purged: 1, failed: 0, r2Objects: 4 });
    expect(deletedKeys).toHaveLength(4); // the files really were deleted...
    expect(deletedKeys.every((k) => k.includes(USER_ID))).toBe(true);
    expect(users.has(USER_ID)).toBe(false);
    expectClean(); // ...and none of those keys was logged
    expect(lines.some((l) => /Bulk deleted \d+ objects/.test(l))).toBe(true);
    expect(lines.some((l) => /1 purged/.test(l))).toBe(true);
  });

  it('a storage failure whose error message names the key is logged without it', async () => {
    const { job } = build((command) => {
      if (command.kind === 'list') {
        return { Contents: [{ Key: `${command.input.Prefix}secret-name.jpg`, Size: 10 }] };
      }
      throw Object.assign(new Error(`AccessDenied: ${command.input.Key} of ${EMAIL}`), {
        code: 'AccessDenied',
      });
    });

    const summary = await job.run(NOW);

    expect(summary).toMatchObject({ purged: 0, failed: 1 });
    expectClean();
    expect(lines.some((l) => /will retry next run/.test(l))).toBe(true);
  });

  it('an unsafe prefix is refused without echoing it', async () => {
    const storage = new StorageService({ get: () => 'x' } as never);
    storage.onModuleInit();
    const spy = jest.spyOn(Logger.prototype, 'error');

    await expect(storage.deleteByPrefix(`photos/`)).rejects.toThrow('unsafe prefix');
    await expect(storage.deleteByPrefix(`photos/${USER_ID}`)).rejects.toThrow(
      expect.objectContaining({ message: expect.not.stringContaining(USER_ID) })
    );
    expect(spy).not.toHaveBeenCalled();
  });
});
