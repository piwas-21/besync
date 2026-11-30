/**
 * Daily like allowance (T-197): the server enforces free 10 / Premium 25 likes a day, counted
 * from the start of the user's own day, in one transaction under a per-user advisory lock.
 *
 * The Prisma double is a small in-memory store (likes + a lock that really serialises the
 * transactions that take it), so the counting, the repeat-like rule, the feed/like agreement
 * and the parallel-request guard are exercised against behaviour, not call shapes.
 */

import { Test } from '@nestjs/testing';
import { HttpException } from '@nestjs/common';
import { DiscoveryService } from './discovery.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { PassUndoService } from './pass-undo.service';
import { VaultService } from './vault.service';
import { NotificationsService } from '../../notifications/services/notifications.service';
import { DAILY_LIKES_REACHED } from './daily-likes';

const ME = 'user-me';
const NOW = new Date('2026-11-30T15:00:00Z');
const UTC_DAY_START = new Date('2026-11-30T00:00:00Z');

interface LikeRow {
  fromUserId: string;
  toUserId: string;
  createdAt: Date;
  note?: string | null;
  isResponse?: boolean;
}

interface LikeWhere {
  fromUserId: string;
  toUserId?: string;
  createdAt: { gte: Date };
  isResponse?: boolean;
}

interface UpsertArgs {
  where: { fromUserId_toUserId: { fromUserId: string; toUserId: string } };
  update: { createdAt: Date; isResponse?: boolean };
  create: LikeRow;
}

interface Options {
  timezone?: string | null;
  /** When false the advisory lock is a no-op (control: shows the harness catches a race). */
  lock?: boolean;
  /** Users with a live like to ME (what a reply answers). */
  incoming?: string[];
}

function makeDb(
  initial: LikeRow[] = [],
  { timezone = null, lock = true, incoming = [] }: Options = {}
) {
  const likes: LikeRow[] = [...initial];
  const calls: string[] = [];
  const wheres: { label: string; where: LikeWhere }[] = [];
  const lockKeys: string[] = [];
  let tail: Promise<void> = Promise.resolve();
  const acquire = (): Promise<() => void> => {
    let release!: () => void;
    const mine = new Promise<void>((resolve) => {
      release = resolve;
    });
    const previous = tail;
    tail = previous.then(() => mine);
    return previous.then(() => release);
  };
  const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

  const likeApi = (label: string) => ({
    findMany: jest.fn(async ({ where }: { where: LikeWhere }) => {
      calls.push(`${label}.like.findMany`);
      wheres.push({ label, where });
      await tick();
      return likes
        .filter(
          (l) =>
            l.fromUserId === where.fromUserId &&
            l.createdAt >= where.createdAt.gte &&
            (where.toUserId === undefined || l.toUserId === where.toUserId) &&
            (where.isResponse === undefined || (l.isResponse ?? false) === where.isResponse)
        )
        .map((l) => ({ toUserId: l.toUserId }));
    }),
    upsert: jest.fn(async ({ where, update, create }: UpsertArgs) => {
      calls.push(`${label}.like.upsert`);
      await tick();
      const key = where.fromUserId_toUserId;
      const existing = likes.find(
        (l) => l.fromUserId === key.fromUserId && l.toUserId === key.toUserId
      );
      if (existing) {
        existing.createdAt = update.createdAt;
        existing.isResponse = update.isResponse ?? false;
        return { id: 'like', ...existing };
      }
      const row: LikeRow = {
        fromUserId: create.fromUserId,
        toUserId: create.toUserId,
        createdAt: create.createdAt,
        isResponse: create.isResponse ?? false,
      };
      likes.push(row);
      return { id: 'like', ...row };
    }),
    findFirst: jest.fn(async ({ where }: { where: { fromUserId: string } }) =>
      incoming.includes(where.fromUserId) ? { id: 'incoming' } : null
    ),
    findUnique: jest.fn(async () => null),
    deleteMany: jest.fn(),
  });

  const db = {
    like: likeApi('db'),
    user: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) =>
        where.id === ME
          ? { profilePausedAt: null, timezone }
          : { id: where.id, accountStatus: 'ACTIVE', deletedAt: null, profilePausedAt: null }
      ),
    },
    block: { findFirst: jest.fn(async () => null), findMany: jest.fn(async () => []) },
    report: { findMany: jest.fn(async () => []) },
    profile: { findUnique: jest.fn(async () => null), findMany: jest.fn(async () => []) },
    match: { findUnique: jest.fn(async () => null) },
    $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => {
      let release: (() => void) | undefined;
      const tx = {
        like: likeApi('tx'),
        $queryRaw: jest.fn(async (_strings: unknown, key: string) => {
          calls.push('tx.lock');
          lockKeys.push(key);
          if (lock) release = await acquire();
          return [{ locked: 1 }];
        }),
      };
      try {
        return await cb(tx);
      } finally {
        release?.();
      }
    }),
  };
  return { db, likes, calls, wheres, lockKeys };
}

describe('Daily like allowance (T-197)', () => {
  const mockPassUndo = { record: jest.fn(), clear: jest.fn() };
  const mockNotifications = { notifyNewMatch: jest.fn() };
  const mockVault = { getVault: jest.fn() };

  async function build(db: unknown): Promise<DiscoveryService> {
    const module = await Test.createTestingModule({
      providers: [
        DiscoveryService,
        { provide: PrismaService, useValue: db },
        { provide: NotificationsService, useValue: mockNotifications },
        { provide: PassUndoService, useValue: mockPassUndo },
        { provide: VaultService, useValue: mockVault },
      ],
    }).compile();
    return module.get(DiscoveryService);
  }

  beforeEach(() => {
    jest.clearAllMocks();
    // fake the clock only: the testing module and the fake db rely on real timers
    jest.useFakeTimers({
      doNotFake: [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ],
    });
    jest.setSystemTime(NOW);
    mockPassUndo.clear.mockResolvedValue(undefined);
    mockVault.getVault.mockResolvedValue(null);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const todayRow = (toUserId: string, at = '2026-11-30T09:00:00Z'): LikeRow => ({
    fromUserId: ME,
    toUserId,
    createdAt: new Date(at),
  });
  const rows = (n: number, at?: string): LikeRow[] =>
    Array.from({ length: n }, (_v, i) => todayRow(`liked-${i}`, at));

  const refusal = async (promise: Promise<unknown>) => {
    try {
      await promise;
    } catch (e) {
      return e as HttpException;
    }
    return undefined;
  };

  describe('the limit', () => {
    it('free: the 10th like succeeds and the 11th is refused with 429 DAILY_LIKES_REACHED', async () => {
      const { db, likes } = makeDb();
      const service = await build(db);

      for (let i = 1; i <= 10; i++) {
        await expect(service.likeProfile(ME, `target-${i}`)).resolves.toMatchObject({
          success: true,
        });
      }
      const error = await refusal(service.likeProfile(ME, 'target-11'));

      expect(error).toBeInstanceOf(HttpException);
      expect(error?.getStatus()).toBe(429);
      expect(error?.getResponse()).toMatchObject({
        statusCode: 429,
        error: 'Too Many Requests',
        code: DAILY_LIKES_REACHED,
        dailyLimit: 10,
      });
      expect(likes).toHaveLength(10);
    });

    it('Premium: 25 likes succeed, the 26th is refused', async () => {
      const { db, likes } = makeDb(rows(24));
      const service = await build(db);

      await expect(service.likeProfile(ME, 'target-25', {}, true)).resolves.toMatchObject({
        success: true,
      });
      const error = await refusal(service.likeProfile(ME, 'target-26', {}, true));

      expect(error?.getStatus()).toBe(429);
      expect(error?.getResponse()).toMatchObject({ code: DAILY_LIKES_REACHED, dailyLimit: 25 });
      expect(likes).toHaveLength(25);
    });

    it('is free-tier unless the caller says Premium (the default never widens the limit)', async () => {
      const { db } = makeDb(rows(10));
      const service = await build(db);

      const error = await refusal(service.likeProfile(ME, 'someone-new'));

      expect(error?.getStatus()).toBe(429);
    });

    it('writes nothing on a refusal: no row, no refresh, no pass-undo clear, no push', async () => {
      const { db, likes } = makeDb(rows(10));
      const service = await build(db);
      const before = likes.map((l) => ({ ...l }));

      await refusal(service.likeProfile(ME, 'someone-new', { note: 'hi' }));

      expect(likes).toEqual(before);
      expect(db.like.upsert).not.toHaveBeenCalled();
      expect(db.$transaction.mock.calls).toHaveLength(1); // only the allowance transaction
      expect(mockPassUndo.clear).not.toHaveBeenCalled();
      expect(mockNotifications.notifyNewMatch).not.toHaveBeenCalled();
    });

    it('a like from yesterday does not count toward today', async () => {
      const { db } = makeDb([
        ...rows(9),
        todayRow('old-1', '2026-11-29T23:59:59Z'),
        todayRow('old-2', '2026-11-29T12:00:00Z'),
      ]);
      const service = await build(db);

      await expect(service.likeProfile(ME, 'target-10')).resolves.toMatchObject({ success: true });
      expect((await refusal(service.likeProfile(ME, 'target-11')))?.getStatus()).toBe(429);
    });
  });

  describe('replies to a received like (T-221)', () => {
    it('a reply is allowed at the limit and is stored as a response', async () => {
      const { db, likes } = makeDb(rows(10), { incoming: ['liked-me'] });
      const service = await build(db);

      await expect(
        service.likeProfile(ME, 'liked-me', {}, false, { isResponse: true })
      ).resolves.toMatchObject({ success: true });

      expect(likes).toHaveLength(11);
      expect(likes.find((l) => l.toUserId === 'liked-me')?.isResponse).toBe(true);
    });

    it('replies do not count toward the day: the 10 normal picks stay available', async () => {
      const { db } = makeDb([], { incoming: ['reply-1', 'reply-2'] });
      const service = await build(db);
      await service.likeProfile(ME, 'reply-1', {}, false, { isResponse: true });
      await service.likeProfile(ME, 'reply-2', {}, false, { isResponse: true });

      for (let i = 1; i <= 10; i++) {
        await expect(service.likeProfile(ME, `target-${i}`)).resolves.toMatchObject({
          success: true,
        });
      }
      expect((await refusal(service.likeProfile(ME, 'target-11')))?.getStatus()).toBe(429);
    });

    it('a reply whose like expired meanwhile is a normal like: checked and counted', async () => {
      const { db, likes } = makeDb(rows(10), { incoming: [] });
      const service = await build(db);

      const error = await refusal(
        service.likeProfile(ME, 'expired-liker', {}, false, { isResponse: true })
      );

      expect(error?.getStatus()).toBe(429);
      expect(likes.some((l) => l.toUserId === 'expired-liker')).toBe(false);
    });

    it('an expired reply under the limit is stored as a normal pick', async () => {
      const { db, likes } = makeDb([], { incoming: [] });
      const service = await build(db);

      await service.likeProfile(ME, 'expired-liker', {}, false, { isResponse: true });

      expect(likes.find((l) => l.toUserId === 'expired-liker')?.isResponse).toBe(false);
    });

    it('a normal like never gets the exemption, whoever the target liked (no oracle)', async () => {
      const { db } = makeDb(rows(10));
      const service = await build(db);

      const error = await refusal(service.likeProfile(ME, 'liked-me'));

      expect(error?.getStatus()).toBe(429);
    });
  });

  describe('repeat likes', () => {
    it('a repeat like of someone already liked today is allowed at the limit and spends no pick', async () => {
      const { db, likes } = makeDb(rows(10));
      const service = await build(db);

      await expect(service.likeProfile(ME, 'liked-3', { note: 'again' })).resolves.toMatchObject({
        success: true,
      });

      expect(likes).toHaveLength(10);
      expect(likes.find((l) => l.toUserId === 'liked-3')?.createdAt).toEqual(NOW);
      // still exactly at the limit: a new person is refused
      expect((await refusal(service.likeProfile(ME, 'new-person')))?.getStatus()).toBe(429);
    });

    it('repeat-liking one person many times never spends more than one pick', async () => {
      const { db, likes } = makeDb(rows(9));
      const service = await build(db);

      for (let i = 0; i < 5; i++) {
        await service.likeProfile(ME, 'same-person');
      }

      expect(likes).toHaveLength(10);
      expect((await refusal(service.likeProfile(ME, 'another')))?.getStatus()).toBe(429);
    });

    it('a repeat like of an earlier-day like at the limit is refused (it would be a new pick)', async () => {
      const { db, likes } = makeDb([
        ...rows(10),
        todayRow('liked-earlier', '2026-11-27T10:00:00Z'),
      ]);
      const service = await build(db);

      const error = await refusal(service.likeProfile(ME, 'liked-earlier'));

      expect(error?.getStatus()).toBe(429);
      // the old row was not refreshed
      expect(likes.find((l) => l.toUserId === 'liked-earlier')?.createdAt).toEqual(
        new Date('2026-11-27T10:00:00Z')
      );
    });

    it('a repeat like of an earlier-day like below the limit restarts createdAt and counts today', async () => {
      const { db, likes } = makeDb([...rows(9), todayRow('liked-earlier', '2026-11-27T10:00:00Z')]);
      const service = await build(db);

      await service.likeProfile(ME, 'liked-earlier');

      expect(likes.find((l) => l.toUserId === 'liked-earlier')?.createdAt).toEqual(NOW);
      // 10 today now: the next new person is refused
      expect((await refusal(service.likeProfile(ME, 'new-person')))?.getStatus()).toBe(429);
    });

    it('treats an upper-case target id as the same person (no double-spend)', async () => {
      const lower = 'abcdef01-0000-4000-8000-000000000001';
      const { db, likes } = makeDb([...rows(9), todayRow(lower)]);
      const service = await build(db);

      await expect(service.likeProfile(ME, lower.toUpperCase())).resolves.toMatchObject({
        success: true,
      });
      expect(likes).toHaveLength(10);
    });
  });

  describe('feed and like agree', () => {
    it('remainingPicks reaches 0 exactly when the like check starts refusing', async () => {
      const { db } = makeDb();
      const service = await build(db);

      for (let spent = 0; spent <= 12; spent++) {
        const feed = await service.getDiscoveryFeed(ME, false);
        const expected = Math.max(0, 10 - spent);
        expect(feed.remainingPicks).toBe(expected);
        expect(feed.dailyLimit).toBe(10);

        const outcome = await refusal(service.likeProfile(ME, `target-${spent}`));
        expect(outcome === undefined).toBe(expected > 0);
      }
    });

    it('Premium: same count, limit 25', async () => {
      const { db } = makeDb(rows(25));
      const service = await build(db);

      const feed = await service.getDiscoveryFeed(ME, true);

      expect(feed.remainingPicks).toBe(0);
      expect(feed.dailyLimit).toBe(25);
      expect((await refusal(service.likeProfile(ME, 'new', {}, true)))?.getStatus()).toBe(429);
    });

    it('both read the same day start (UTC when no timezone is stored)', async () => {
      const { db, wheres } = makeDb(rows(2));
      const service = await build(db);

      await service.getDiscoveryFeed(ME, false);
      await service.likeProfile(ME, 'someone');

      const feedWhere = wheres.find((w) => w.label === 'db')!.where;
      const likeWhere = wheres.find((w) => w.label === 'tx')!.where;
      // feed hiding counts every like of the day; the allowance count leaves replies out
      expect(feedWhere).toEqual({ fromUserId: ME, createdAt: { gte: UTC_DAY_START } });
      expect(likeWhere).toEqual({ ...feedWhere, isResponse: false });
    });

    it('a liked-back profile stays out of the feed the same day, and spends no pick', async () => {
      const { db } = makeDb([], { incoming: ['replied-to'] });
      const service = await build(db);
      await service.likeProfile(ME, 'replied-to', {}, false, { isResponse: true });

      const feed = await service.getDiscoveryFeed(ME, false);

      const calls = db.profile.findMany.mock.calls as unknown as {
        where: { userId: { notIn: string[] } };
      }[][];
      const profileWhere = calls[0]![0]!;
      expect(profileWhere.where.userId.notIn).toContain('replied-to');
      expect(feed.remainingPicks).toBe(10);
    });

    it("both use the user's own day: Pacific/Auckland sees yesterday's like as yesterday", async () => {
      // 10:00 UTC on the 30th is 23:00 on the 30th in Auckland (UTC+13); now is 12:30 on 1 Dec there
      jest.setSystemTime(new Date('2026-11-30T23:30:00Z'));
      const early = rows(10, '2026-11-30T10:00:00Z');
      const nz = makeDb(early, { timezone: 'Pacific/Auckland' });
      const utc = makeDb(early, { timezone: null });

      const nzService = await build(nz.db);
      const nzFeed = await nzService.getDiscoveryFeed(ME, false);
      await expect(nzService.likeProfile(ME, 'fresh')).resolves.toMatchObject({ success: true });

      const utcService = await build(utc.db);
      const utcFeed = await utcService.getDiscoveryFeed(ME, false);
      const utcError = await refusal(utcService.likeProfile(ME, 'fresh'));

      expect(nzFeed.remainingPicks).toBe(10); // new local day, nothing spent yet
      expect(utcFeed.remainingPicks).toBe(0); // the UTC day still holds all ten
      expect(utcError?.getStatus()).toBe(429);
    });

    it('a timezone that is stored but no longer valid falls back to UTC instead of failing', async () => {
      const { db } = makeDb(rows(10), { timezone: 'Not/AZone' });
      const service = await build(db);

      const feed = await service.getDiscoveryFeed(ME, false);

      expect(feed.remainingPicks).toBe(0);
    });
  });

  describe('parallel requests', () => {
    it('takes the per-user lock first, then counts and writes inside the same transaction', async () => {
      const { db, calls } = makeDb();
      const service = await build(db);

      await service.likeProfile(ME, 'target-1');

      expect(calls).toEqual(['tx.lock', 'tx.like.findMany', 'tx.like.upsert']);
      // the count and the write did not go through the outer client
      expect(db.like.findMany).not.toHaveBeenCalled();
      expect(db.like.upsert).not.toHaveBeenCalled();
    });

    it('locks on the sender, not on the target or a shared key', async () => {
      const { db, lockKeys } = makeDb();
      const service = await build(db);

      await service.likeProfile(ME, 'target-1');
      await service.likeProfile(ME, 'target-2');

      expect(lockKeys).toEqual([`likes:${ME}`, `likes:${ME}`]);
    });

    it('15 parallel likes from a free user: exactly 10 succeed, 5 are refused, 10 rows', async () => {
      const { db, likes } = makeDb();
      const service = await build(db);

      const results = await Promise.allSettled(
        Array.from({ length: 15 }, (_v, i) => service.likeProfile(ME, `target-${i}`))
      );

      const ok = results.filter((r) => r.status === 'fulfilled');
      const refused = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
      expect(ok).toHaveLength(10);
      expect(refused).toHaveLength(5);
      expect(refused.every((r) => (r.reason as HttpException).getStatus() === 429)).toBe(true);
      expect(likes).toHaveLength(10);
    });

    it('parallel repeat likes of one person never use a second pick', async () => {
      const { db, likes } = makeDb(rows(9));
      const service = await build(db);

      const results = await Promise.allSettled(
        Array.from({ length: 6 }, () => service.likeProfile(ME, 'same-person'))
      );

      expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
      expect(likes).toHaveLength(10);
    });

    it('control: without the lock the same parallel burst overshoots (the harness sees the race)', async () => {
      const { db, likes } = makeDb([], { lock: false });
      const service = await build(db);

      await Promise.allSettled(
        Array.from({ length: 15 }, (_v, i) => service.likeProfile(ME, `target-${i}`))
      );

      expect(likes.length).toBeGreaterThan(10);
    });
  });
});
