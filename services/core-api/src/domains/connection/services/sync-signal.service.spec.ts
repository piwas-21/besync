/**
 * Sync Signal Service Tests
 *
 * Sync Signal = BeSync's enhanced "Super Like"
 * Features: 1 FREE/day, mandatory "Why" message, bounded Karma boost
 * Security: same target guards as discovery likes (block / status / self in any UUID
 * casing), verified sender, karma farming caps, race-free daily limit.
 *
 * @module SyncSignalService
 */

import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import {
  KARMA_COLUMN_MAX,
  KARMA_SIGNAL_CEILING,
  KARMA_SIGNAL_MAX_GAIN,
  MIN_SENDER_ACCOUNT_AGE_DAYS,
  RECEIVER_DAILY_KARMA_SIGNAL_CAP,
  SyncSignalService,
} from './sync-signal.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { NotificationsService } from '../../notifications/services/notifications.service';

import { asPromise } from '../../../common/async/as-promise';
const SENDER_ID = 'user-123';
const RECEIVER_ID = 'user-456';
const DAY_MS = 24 * 60 * 60 * 1000;

// Mock PrismaService
const mockNotifications = { notifyNewMatch: jest.fn() };

const mockPrismaService = {
  user: {
    findUnique: jest.fn(),
  },
  block: {
    findFirst: jest.fn(),
  },
  syncSignal: {
    create: jest.fn(),
    findFirst: jest.fn(),
    count: jest.fn(),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  match: { findUnique: jest.fn(), create: jest.fn() },
  conversation: { upsert: jest.fn() },
  profile: {
    updateMany: jest.fn(),
  },
  photo: { findFirst: jest.fn(), findMany: jest.fn() },
  profilePrompt: { findFirst: jest.fn(), findMany: jest.fn() },
  $queryRaw: jest.fn(),
  $transaction: jest.fn(),
};

const activeUser = {
  accountStatus: 'ACTIVE',
  deletedAt: null,
  emailVerified: true,
  phoneVerified: false,
  createdAt: new Date(Date.now() - 30 * DAY_MS),
};

/** Wire user.findUnique: sender and receiver rows by id (the row carries its own id). */
function mockUsers(
  sender: Record<string, unknown> | null = activeUser,
  receiver: Record<string, unknown> | null = activeUser,
  ids: { sender: string; receiver: string } = { sender: SENDER_ID, receiver: RECEIVER_ID }
) {
  mockPrismaService.user.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
    asPromise(() => {
      if (where.id === ids.sender) return sender && { id: ids.sender, ...sender };
      if (where.id === ids.receiver) return receiver && { id: ids.receiver, ...receiver };
      return null;
    })
  );
}

/** count() serves both "sent today" (fromUserId) and "received in 24h" (toUserId). */
function mockCounts(sentToday: number, receivedLast24h = 0) {
  mockPrismaService.syncSignal.count.mockImplementation(
    ({ where }: { where: Record<string, unknown> }) =>
      Promise.resolve('fromUserId' in where ? sentToday : receivedLast24h)
  );
}

function mockSendHappyPath(opts: { sentToday?: number; receivedLast24h?: number } = {}) {
  mockUsers();
  mockPrismaService.block.findFirst.mockResolvedValue(null);
  mockCounts(opts.sentToday ?? 0, opts.receivedLast24h ?? 0);
  mockPrismaService.syncSignal.findFirst.mockResolvedValue(null);
  mockPrismaService.syncSignal.create.mockResolvedValue({
    id: 'signal-1',
    fromUserId: SENDER_ID,
    toUserId: RECEIVER_ID,
    createdAt: new Date(),
  });
  mockPrismaService.profile.updateMany.mockResolvedValue({ count: 1 });
}

/** Expect `promise` to reject with an HttpException of the given status. */
async function expectStatus(promise: Promise<unknown>, status: number) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e
  );
  expect(error).toBeInstanceOf(HttpException);
  expect((error as HttpException).getStatus()).toBe(status);
  return error as HttpException;
}

describe('SyncSignalService', () => {
  let service: SyncSignalService;

  beforeEach(async () => {
    jest.resetAllMocks();
    mockPrismaService.$transaction.mockImplementation(
      (fn: (tx: typeof mockPrismaService) => unknown) => asPromise(() => fn(mockPrismaService))
    );
    mockPrismaService.$queryRaw.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SyncSignalService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();

    service = module.get<SyncSignalService>(SyncSignalService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('sendSignal', () => {
    const message = 'I love your hiking photos!';

    it('should send a Sync Signal with mandatory message', async () => {
      mockSendHappyPath();

      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(result).toEqual({ success: true, signalId: 'signal-1', remainingToday: 0 });
      expect(mockPrismaService.syncSignal.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          fromUserId: SENDER_ID,
          toUserId: RECEIVER_ID,
          message,
        }),
      });
    });

    describe('item the signal was sent from (T-214)', () => {
      const PHOTO_ID = '550e8400-e29b-41d4-a716-446655440001';

      it('stores a photo or prompt that belongs to the receiver', async () => {
        mockSendHappyPath();
        mockPrismaService.photo.findFirst.mockResolvedValue({ id: PHOTO_ID });
        mockPrismaService.profilePrompt.findFirst.mockResolvedValue({ id: PHOTO_ID });

        await service.sendSignal(SENDER_ID, RECEIVER_ID, message, false, {
          type: 'photo',
          id: PHOTO_ID,
        });

        expect(mockPrismaService.photo.findFirst).toHaveBeenCalledWith({
          where: { id: PHOTO_ID, profile: { userId: RECEIVER_ID } },
          select: { id: true },
        });
        expect(mockPrismaService.syncSignal.create).toHaveBeenCalledWith({
          data: expect.objectContaining({ targetType: 'photo', targetId: PHOTO_ID }),
        });

        mockPrismaService.syncSignal.create.mockClear();
        await service.sendSignal(SENDER_ID, RECEIVER_ID, message, true, {
          type: 'prompt',
          id: PHOTO_ID,
        });
        expect(mockPrismaService.profilePrompt.findFirst).toHaveBeenCalledWith({
          where: { id: PHOTO_ID, profile: { userId: RECEIVER_ID } },
          select: { id: true },
        });
        expect(mockPrismaService.syncSignal.create).toHaveBeenCalledWith({
          data: expect.objectContaining({ targetType: 'prompt', targetId: PHOTO_ID }),
        });
      });

      it('stores null for a whole-profile signal', async () => {
        mockSendHappyPath();

        await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

        expect(mockPrismaService.photo.findFirst).not.toHaveBeenCalled();
        expect(mockPrismaService.syncSignal.create).toHaveBeenCalledWith({
          data: expect.objectContaining({ targetType: null, targetId: null }),
        });
      });

      it('answers 400 SIGNAL_TARGET_INVALID for an item that is not the receivers, and writes nothing', async () => {
        mockSendHappyPath();
        mockPrismaService.photo.findFirst.mockResolvedValue(null);
        mockPrismaService.profilePrompt.findFirst.mockResolvedValue(null);

        for (const type of ['photo', 'prompt'] as const) {
          const error = await expectStatus(
            service.sendSignal(SENDER_ID, RECEIVER_ID, message, false, { type, id: PHOTO_ID }),
            400
          );
          expect((error.getResponse() as { code: string }).code).toBe('SIGNAL_TARGET_INVALID');
        }
        expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
        expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
      });
    });

    it('should store the trimmed message', async () => {
      mockSendHappyPath();

      await service.sendSignal(SENDER_ID, RECEIVER_ID, `   ${message}   `);

      expect(mockPrismaService.syncSignal.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ message }),
      });
    });

    it('should reject signal without message with 400', async () => {
      await expectStatus(service.sendSignal(SENDER_ID, RECEIVER_ID, ''), 400);
    });

    it('should reject a whitespace-only message with 400', async () => {
      await expectStatus(service.sendSignal(SENDER_ID, RECEIVER_ID, '           '), 400);
      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
    });

    it('should reject signal with message under 10 characters with 400', async () => {
      const error = await expectStatus(service.sendSignal(SENDER_ID, RECEIVER_ID, 'Hi'), 400);
      expect(error.message).toContain('10 characters');
    });

    it('should reject a message over 500 characters with 400', async () => {
      const error = await expectStatus(
        service.sendSignal(SENDER_ID, RECEIVER_ID, 'x'.repeat(501)),
        400
      );
      expect(error.message).toContain('500 characters');
      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
    });

    it('should accept a message of exactly 500 characters', async () => {
      mockSendHappyPath();

      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, 'x'.repeat(500));

      expect(result.success).toBe(true);
    });

    it('should answer 429 when a free user hits the daily limit', async () => {
      mockSendHappyPath({ sentToday: 1 }); // Already sent 1 today

      const error = await expectStatus(
        service.sendSignal(SENDER_ID, RECEIVER_ID, message, false),
        429
      );

      expect(error.message).toContain('daily limit');
      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
    });

    it('should allow premium users to send multiple signals', async () => {
      mockSendHappyPath({ sentToday: 3 }); // Already sent 3 today

      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, message, true);

      expect(result.success).toBe(true);
      expect(result.remainingToday).toBe(1); // 5 - 3 - 1
    });

    it('should answer 429 at 5 per day for premium users', async () => {
      mockSendHappyPath({ sentToday: 5 });

      const error = await expectStatus(
        service.sendSignal(SENDER_ID, RECEIVER_ID, message, true),
        429
      );

      expect(error.message).toContain('daily limit of 5');
    });

    it('should answer 409 for a duplicate signal to the same user', async () => {
      mockSendHappyPath();
      mockPrismaService.syncSignal.findFirst.mockResolvedValue({ id: 'existing-signal' });

      await expect(service.sendSignal(SENDER_ID, RECEIVER_ID, message)).rejects.toThrow(
        ConflictException
      );
      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
    });

    it('should answer 409 when a concurrent send wins the unique constraint', async () => {
      mockSendHappyPath();
      mockPrismaService.syncSignal.create.mockRejectedValue({ code: 'P2002' });

      await expect(service.sendSignal(SENDER_ID, RECEIVER_ID, message)).rejects.toThrow(
        ConflictException
      );
      expect(mockPrismaService.profile.updateMany).not.toHaveBeenCalled();
    });

    it('should answer 500 for other create errors', async () => {
      mockSendHappyPath();
      mockPrismaService.syncSignal.create.mockRejectedValue(new Error('db down'));

      await expectStatus(service.sendSignal(SENDER_ID, RECEIVER_ID, message), 500);
    });
  });

  describe('sendSignal target guards (parity with discovery likeProfile)', () => {
    const message = 'I love your hiking photos!';

    it('rejects signalling yourself with 400 before touching the database', async () => {
      await expect(service.sendSignal(SENDER_ID, SENDER_ID, message)).rejects.toThrow(
        BadRequestException
      );

      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
      expect(mockPrismaService.user.findUnique).not.toHaveBeenCalled();
    });

    it('rejects an UPPERCASE copy of your own id (Postgres UUIDs are case-insensitive)', async () => {
      const uuid = '550e8400-e29b-41d4-a716-446655440000';
      mockUsers(activeUser, activeUser, { sender: uuid, receiver: uuid });

      await expect(service.sendSignal(uuid, uuid.toUpperCase(), message)).rejects.toThrow(
        BadRequestException
      );
      await expect(service.sendSignal(uuid.toUpperCase(), uuid, message)).rejects.toThrow(
        BadRequestException
      );

      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
      expect(mockPrismaService.profile.updateMany).not.toHaveBeenCalled();
    });

    it('rejects when the looked-up target row is the sender, whatever the input said', async () => {
      mockSendHappyPath();
      // Lookup by the requested id returns the sender's own row (e.g. an alias of the same uuid)
      mockPrismaService.user.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
        asPromise(() =>
          where.id === SENDER_ID
            ? { id: SENDER_ID, ...activeUser }
            : { id: SENDER_ID.toUpperCase(), ...activeUser }
        )
      );

      await expect(service.sendSignal(SENDER_ID, 'alias-of-sender', message)).rejects.toThrow(
        BadRequestException
      );
      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
    });

    it('looks users up by the lowercase id', async () => {
      mockUsers(activeUser, activeUser, { sender: 'user-abc', receiver: 'user-def' });
      mockPrismaService.block.findFirst.mockResolvedValue(null);
      mockCounts(0);
      mockPrismaService.syncSignal.findFirst.mockResolvedValue(null);
      mockPrismaService.syncSignal.create.mockResolvedValue({ id: 's' });
      mockPrismaService.profile.updateMany.mockResolvedValue({ count: 1 });

      await service.sendSignal('USER-ABC', 'USER-DEF', message);

      expect(mockPrismaService.syncSignal.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ fromUserId: 'user-abc', toUserId: 'user-def' }),
      });
    });

    it('returns 404 when the target user does not exist', async () => {
      mockSendHappyPath();
      mockUsers(activeUser, null);

      await expect(service.sendSignal(SENDER_ID, RECEIVER_ID, message)).rejects.toThrow(
        new NotFoundException('User not found')
      );

      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
    });

    it.each(['SUSPENDED', 'BANNED', 'DEACTIVATED', 'PENDING'])(
      'returns 404 when the target account is %s',
      async (accountStatus) => {
        mockSendHappyPath();
        mockUsers(activeUser, { ...activeUser, accountStatus });

        await expect(service.sendSignal(SENDER_ID, RECEIVER_ID, message)).rejects.toThrow(
          NotFoundException
        );

        expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
      }
    );

    it('returns 404 when the target account is deleted', async () => {
      mockSendHappyPath();
      mockUsers(activeUser, { ...activeUser, deletedAt: new Date() });

      await expect(service.sendSignal(SENDER_ID, RECEIVER_ID, message)).rejects.toThrow(
        NotFoundException
      );
    });

    it('returns the same 404 for a paused target as for a missing one (T-075)', async () => {
      mockSendHappyPath();
      mockUsers(activeUser, { ...activeUser, profilePausedAt: new Date() });
      const paused = await expectStatus(service.sendSignal(SENDER_ID, RECEIVER_ID, message), 404);

      mockUsers(activeUser, null);
      const missing = await expectStatus(service.sendSignal(SENDER_ID, RECEIVER_ID, message), 404);

      expect(paused.getResponse()).toEqual(missing.getResponse());
      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
    });

    it('returns 409 PROFILE_PAUSED when the sender is paused (T-075)', async () => {
      mockSendHappyPath();
      mockUsers({ ...activeUser, profilePausedAt: new Date() }, activeUser);

      const error = await expectStatus(service.sendSignal(SENDER_ID, RECEIVER_ID, message), 409);

      expect(error.getResponse()).toMatchObject({ code: 'PROFILE_PAUSED' });
      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
    });

    it('returns the same 404 when either side blocked the other', async () => {
      mockSendHappyPath();
      mockPrismaService.block.findFirst.mockResolvedValue({ id: 'block-1' });

      await expect(service.sendSignal(SENDER_ID, RECEIVER_ID, message)).rejects.toThrow(
        new NotFoundException('User not found')
      );

      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
      expect(mockPrismaService.profile.updateMany).not.toHaveBeenCalled();
    });

    it('checks the block in both directions', async () => {
      mockSendHappyPath();
      mockPrismaService.block.findFirst.mockResolvedValue({ id: 'block-1' });

      await expect(service.sendSignal(SENDER_ID, RECEIVER_ID, message)).rejects.toThrow(
        NotFoundException
      );

      expect(mockPrismaService.block.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [
            { blockerUserId: SENDER_ID, blockedUserId: RECEIVER_ID },
            { blockerUserId: RECEIVER_ID, blockedUserId: SENDER_ID },
          ],
        },
        select: { id: true },
      });
    });
  });

  describe('sendSignal sender verification', () => {
    const message = 'I love your hiking photos!';

    it('returns 403 with a clear message when neither email nor phone is verified', async () => {
      mockSendHappyPath();
      mockUsers({ ...activeUser, emailVerified: false, phoneVerified: false });

      await expect(service.sendSignal(SENDER_ID, RECEIVER_ID, message)).rejects.toThrow(
        new ForbiddenException('Verify your email or phone number before sending Sync Signals')
      );

      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
    });

    it('allows a sender with only a verified email', async () => {
      mockSendHappyPath();
      mockUsers({ ...activeUser, emailVerified: true, phoneVerified: false });

      expect((await service.sendSignal(SENDER_ID, RECEIVER_ID, message)).success).toBe(true);
    });

    it('allows a sender with only a verified phone', async () => {
      mockSendHappyPath();
      mockUsers({ ...activeUser, emailVerified: false, phoneVerified: true });

      expect((await service.sendSignal(SENDER_ID, RECEIVER_ID, message)).success).toBe(true);
    });

    it('returns 403 when the sender account is no longer active', async () => {
      mockSendHappyPath();
      mockUsers({ ...activeUser, accountStatus: 'SUSPENDED' });

      await expect(service.sendSignal(SENDER_ID, RECEIVER_ID, message)).rejects.toThrow(
        ForbiddenException
      );
    });

    it('returns 403 when the sender row is gone', async () => {
      mockSendHappyPath();
      mockUsers(null);

      await expect(service.sendSignal(SENDER_ID, RECEIVER_ID, message)).rejects.toThrow(
        ForbiddenException
      );
    });
  });

  describe('sendSignal locking', () => {
    const message = 'I love your hiking photos!';
    const lockKeys = () => mockPrismaService.$queryRaw.mock.calls.map((c) => String(c[1]));

    it('runs count + create inside one transaction holding both user locks', async () => {
      mockSendHappyPath();

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(lockKeys()).toEqual([`syncsignal:${SENDER_ID}`, `syncsignal:${RECEIVER_ID}`]);
      expect(String(mockPrismaService.$queryRaw.mock.calls[0]![0].join('?'))).toContain(
        'pg_advisory_xact_lock(hashtext('
      );
    });

    it('locks in sorted id order so A->B and B->A cannot deadlock', async () => {
      mockUsers(activeUser, activeUser, { sender: 'user-zzz', receiver: 'user-aaa' });
      mockPrismaService.block.findFirst.mockResolvedValue(null);
      mockCounts(0);
      mockPrismaService.syncSignal.findFirst.mockResolvedValue(null);
      mockPrismaService.syncSignal.create.mockResolvedValue({ id: 's' });
      mockPrismaService.profile.updateMany.mockResolvedValue({ count: 1 });

      await service.sendSignal('user-zzz', 'user-aaa', message);

      expect(lockKeys()).toEqual(['syncsignal:user-aaa', 'syncsignal:user-zzz']);
    });

    it('locks in code-unit order, not locale order, so every instance agrees', async () => {
      // localeCompare puts 'user-é' first; code-unit order puts 'user-f' first.
      mockUsers(activeUser, activeUser, { sender: 'user-é', receiver: 'user-f' });
      mockPrismaService.block.findFirst.mockResolvedValue(null);
      mockCounts(0);
      mockPrismaService.syncSignal.findFirst.mockResolvedValue(null);
      mockPrismaService.syncSignal.create.mockResolvedValue({ id: 's' });
      mockPrismaService.profile.updateMany.mockResolvedValue({ count: 1 });

      await service.sendSignal('user-é', 'user-f', message);

      expect(lockKeys()).toEqual(['syncsignal:user-f', 'syncsignal:user-é']);
    });

    it('takes the locks before reading any count', async () => {
      mockSendHappyPath();
      const order: string[] = [];
      mockPrismaService.$queryRaw.mockImplementation(() =>
        asPromise(() => {
          order.push('lock');
          return [];
        })
      );
      mockPrismaService.syncSignal.count.mockImplementation(() =>
        asPromise(() => {
          order.push('count');
          return 0;
        })
      );

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(order.slice(0, 3)).toEqual(['lock', 'lock', 'count']);
    });
  });

  describe('sendSignal under concurrency', () => {
    const message = 'I love your hiking photos!';
    const SENDER = 'sender-1';
    const receivers = Array.from({ length: 10 }, (_, i) => `receiver-${i}`);

    /**
     * Stateful in-memory stand-in for the DB: signals live in an array, every read/write
     * yields to the event loop (so un-serialised callers really interleave), and
     * pg_advisory_xact_lock is a mutex released when the transaction ends.
     */
    function createFakeDb(opts: { honourLocks: boolean }) {
      const signals: { fromUserId: string; toUserId: string; createdAt: Date }[] = [];
      const lockQueues = new Map<string, Promise<void>>();
      const tick = () => new Promise<void>((resolve) => setImmediate(resolve));

      const makeTx = (releasers: (() => void)[]) => ({
        $queryRaw: async (_strings: unknown, key: unknown) => {
          if (!opts.honourLocks) return [];
          const k = String(key);
          while (lockQueues.has(k)) await lockQueues.get(k);
          let release!: () => void;
          lockQueues.set(
            k,
            new Promise<void>((resolve) => {
              release = () => {
                lockQueues.delete(k);
                resolve();
              };
            })
          );
          releasers.push(release);
          return [];
        },
        syncSignal: {
          count: async ({ where }: { where: Record<string, any> }) => {
            await tick();
            return signals.filter((s) =>
              'fromUserId' in where
                ? s.fromUserId === where.fromUserId && s.createdAt >= where.createdAt.gte
                : s.toUserId === where.toUserId && s.createdAt >= where.createdAt.gte
            ).length;
          },
          findFirst: async ({ where }: { where: Record<string, any> }) => {
            await tick();
            return (
              signals.find(
                (s) => s.fromUserId === where.fromUserId && s.toUserId === where.toUserId
              ) ?? null
            );
          },
          create: async ({ data }: { data: Record<string, any> }) => {
            await tick();
            signals.push({
              fromUserId: data.fromUserId,
              toUserId: data.toUserId,
              createdAt: new Date(),
            });
            return { id: `signal-${signals.length}` };
          },
        },
      });

      const db: any = {
        user: {
          findUnique: ({ where }: { where: { id: string } }) =>
            Promise.resolve({
              id: where.id,
              ...activeUser,
            }),
        },
        block: { findFirst: () => Promise.resolve(null) },
        profile: { updateMany: () => Promise.resolve({ count: 1 }) },
        $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
          const releasers: (() => void)[] = [];
          try {
            return await fn(makeTx(releasers));
          } finally {
            releasers.forEach((release) => release());
          }
        },
      };
      return { db, signals };
    }

    async function sendAll(honourLocks: boolean, isPremium = false) {
      const { db, signals } = createFakeDb({ honourLocks });
      const module = await Test.createTestingModule({
        providers: [
          SyncSignalService,
          { provide: PrismaService, useValue: db },
          { provide: NotificationsService, useValue: mockNotifications },
        ],
      }).compile();
      const svc = module.get(SyncSignalService);

      const results = await Promise.allSettled(
        receivers.map((r) => svc.sendSignal(SENDER, r, message, isPremium))
      );
      return { results, signals };
    }

    it('10 concurrent sends from a free user create exactly 1 signal (rest are 429)', async () => {
      const { results, signals } = await sendAll(true);

      expect(signals).toHaveLength(1);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const rejected = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
      expect(rejected).toHaveLength(9);
      for (const r of rejected) {
        expect((r.reason as HttpException).getStatus()).toBe(429);
      }
    });

    it('10 concurrent sends from a premium user create exactly 5 signals', async () => {
      const { signals } = await sendAll(true, true);

      expect(signals).toHaveLength(5);
    });

    it('control: without the locks the same race lets several signals through', async () => {
      const { signals } = await sendAll(false);

      expect(signals.length).toBeGreaterThan(1);
    });

    it('serialises the receiver 24h karma cap too: concurrent senders cannot all earn karma', async () => {
      // 10 different premium-less senders -> ONE receiver, all at once. Only the first
      // RECEIVER_DAILY_KARMA_SIGNAL_CAP may be counted as under the cap.
      const { db } = createFakeDb({ honourLocks: true });
      const boosted: string[] = [];
      db.profile.updateMany = ({ where }: { where: { userId: string } }) =>
        asPromise(() => {
          boosted.push(where.userId);
          return { count: 1 };
        });
      const module = await Test.createTestingModule({
        providers: [
          SyncSignalService,
          { provide: PrismaService, useValue: db },
          { provide: NotificationsService, useValue: mockNotifications },
        ],
      }).compile();
      const svc = module.get(SyncSignalService);

      const senders = Array.from({ length: 10 }, (_, i) => `sender-${i}`);
      await Promise.all(senders.map((s) => svc.sendSignal(s, 'the-receiver', message)));

      expect(boosted.filter((id) => id === 'the-receiver')).toHaveLength(
        RECEIVER_DAILY_KARMA_SIGNAL_CAP
      );
    });
  });

  describe('getReceivedSignals', () => {
    const userId = 'user-456';

    it('returns targetType, targetId and the receiver-owned item; hides a foreign item (AC7)', async () => {
      const base = {
        fromUserId: 'user-123',
        toUserId: userId,
        message: 'Great profile!',
        createdAt: new Date(),
        fromUser: { id: 'user-123', profile: { displayName: 'John' } },
      };
      mockPrismaService.syncSignal.findMany.mockResolvedValue([
        { ...base, id: 's-1', targetType: 'photo', targetId: 'ph-1' },
        { ...base, id: 's-2', targetType: 'prompt', targetId: 'pp-1' },
        { ...base, id: 's-3', targetType: null, targetId: null },
      ]);
      mockPrismaService.photo.findMany.mockResolvedValue([
        { id: 'ph-1', url: 'https://cdn/a.jpg', profile: { userId } },
      ]);
      mockPrismaService.profilePrompt.findMany.mockResolvedValue([
        {
          id: 'pp-1',
          answer: 'Tea',
          prompt: { text: 'Morning' },
          profile: { userId: 'someone-else' },
        },
      ]);

      const result = await service.getReceivedSignals(userId);

      expect(result[0]).toMatchObject({
        targetType: 'photo',
        targetId: 'ph-1',
        item: { type: 'photo', url: 'https://cdn/a.jpg' },
      });
      expect(result[1]).toMatchObject({ targetType: 'prompt', targetId: 'pp-1' });
      expect(result[1]).not.toHaveProperty('item');
      expect(result[2]).toMatchObject({ targetType: null, targetId: null });
      expect(result[2]).not.toHaveProperty('item');
      expect(mockPrismaService.photo.findMany).toHaveBeenCalledTimes(1);
    });

    it('should return received signals with sender info', async () => {
      mockPrismaService.syncSignal.findMany.mockResolvedValue([
        {
          id: 'signal-1',
          fromUserId: 'user-123',
          toUserId: userId,
          message: 'Great profile!',
          createdAt: new Date(),
          fromUser: { id: 'user-123', profile: { displayName: 'John' } },
        },
      ]);

      const result = await service.getReceivedSignals(userId);

      expect(result).toHaveLength(1);
      expect(result[0]?.message).toBe('Great profile!');
    });

    it('filters out inactive/deleted senders and blocked pairs in both directions', async () => {
      mockPrismaService.syncSignal.findMany.mockResolvedValue([]);

      await service.getReceivedSignals(userId);

      const args = mockPrismaService.syncSignal.findMany.mock.calls[0]![0];
      expect(args.where.toUserId).toBe(userId);
      expect(args.where.responded).toBe(false);
      expect(args.where.fromUser).toEqual({
        accountStatus: 'ACTIVE',
        deletedAt: null,
        profilePausedAt: null,
        // the sender blocked the receiver
        blocks: { none: { blockedUserId: userId } },
        // the receiver blocked the sender
        blockedBy: { none: { blockerUserId: userId } },
      });
    });

    it('hides a paused sender via the query only; nothing is deleted, so resuming restores it (T-075)', async () => {
      mockPrismaService.syncSignal.findMany.mockResolvedValue([]);

      await service.getReceivedSignals(userId);
      await service.getReceivedSignals(userId); // after the sender resumed: same query, no state

      for (const call of mockPrismaService.syncSignal.findMany.mock.calls) {
        expect(call[0].where.fromUser.profilePausedAt).toBeNull();
      }
      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
    });

    it('bounds the read: newest first, default 100, explicit limit honoured', async () => {
      mockPrismaService.syncSignal.findMany.mockResolvedValue([]);

      await service.getReceivedSignals(userId);
      await service.getReceivedSignals(userId, 12);

      const calls = mockPrismaService.syncSignal.findMany.mock.calls;
      const first = calls[0]![0];
      const second = calls[1]![0];
      expect(first.take).toBe(100);
      expect(first.orderBy).toEqual({ createdAt: 'desc' });
      expect(second.take).toBe(12);
    });
  });

  describe('the sender day (T-197)', () => {
    const message = 'Your travel photos are amazing!';
    const NZ = { ...activeUser, timezone: 'Pacific/Auckland' };

    afterEach(() => jest.useRealTimers());

    function at(iso: string) {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
      jest.setSystemTime(new Date(iso));
    }
    const sentTodayWhere = () =>
      mockPrismaService.syncSignal.count.mock.calls
        .map((c) => c[0].where)
        .find((w: Record<string, unknown>) => 'fromUserId' in w);

    it('counts signals since the start of the sender day in their timezone', async () => {
      // 23:30 UTC on the 30th is 12:30 on 1 December in Auckland (UTC+13)
      at('2026-11-30T23:30:00Z');
      mockSendHappyPath();
      mockUsers(NZ);

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(sentTodayWhere().createdAt.gte).toEqual(new Date('2026-11-30T11:00:00Z'));
    });

    it('is the UTC day when the sender has no timezone', async () => {
      at('2026-11-30T23:30:00Z');
      mockSendHappyPath();

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(sentTodayWhere().createdAt.gte).toEqual(new Date('2026-11-30T00:00:00Z'));
    });

    it('still answers 429 at its own limit (1 free, 5 Premium) in the sender day', async () => {
      at('2026-11-30T23:30:00Z');
      mockSendHappyPath({ sentToday: 1 });
      mockUsers(NZ);

      await expectStatus(service.sendSignal(SENDER_ID, RECEIVER_ID, message, false), 429);
      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();

      mockSendHappyPath({ sentToday: 5 });
      mockUsers(NZ);
      await expectStatus(service.sendSignal(SENDER_ID, RECEIVER_ID, message, true), 429);
    });

    it('creates no Like row, so it spends none of the daily like picks (and cannot raise them)', async () => {
      mockSendHappyPath();

      await expect(service.sendSignal(SENDER_ID, RECEIVER_ID, message)).resolves.toMatchObject({
        success: true,
      });

      // the Prisma double has no like model: any Like write would have thrown
      expect(mockPrismaService).not.toHaveProperty('like');
    });

    it('getRemainingSignals counts from the same sender day', async () => {
      at('2026-11-30T23:30:00Z');
      mockPrismaService.user.findUnique.mockResolvedValue({ timezone: 'Pacific/Auckland' });
      mockPrismaService.syncSignal.count.mockResolvedValue(0);

      await service.getRemainingSignals(SENDER_ID, false);

      expect(sentTodayWhere().createdAt.gte).toEqual(new Date('2026-11-30T11:00:00Z'));
    });
  });

  describe('getRemainingSignals', () => {
    const userId = 'user-123';

    it('should return 1 for free user who has not sent today', async () => {
      mockPrismaService.syncSignal.count.mockResolvedValue(0);

      const result = await service.getRemainingSignals(userId, false);

      expect(result).toBe(1);
    });

    it('should return 0 for free user who sent today', async () => {
      mockPrismaService.syncSignal.count.mockResolvedValue(1);

      const result = await service.getRemainingSignals(userId, false);

      expect(result).toBe(0);
    });

    it('should return 5 minus sent count for premium user', async () => {
      mockPrismaService.syncSignal.count.mockResolvedValue(2);

      const result = await service.getRemainingSignals(userId, true);

      expect(result).toBe(3); // 5 - 2 = 3
    });
  });

  describe('Karma integration', () => {
    const message = 'Your travel photos are amazing!';

    const incrementCall = (userId: string, boost: number) => ({
      where: { userId, karmaScore: { lte: Number((KARMA_SIGNAL_CEILING - boost).toFixed(1)) } },
      data: { karmaScore: { increment: boost } },
    });

    it('caps signal karma at +2.0 above the 5.0 default (7.0)', () => {
      expect(KARMA_SIGNAL_MAX_GAIN).toBe(2);
      expect(KARMA_SIGNAL_CEILING).toBe(7);
      expect(KARMA_SIGNAL_CEILING).toBeLessThanOrEqual(KARMA_COLUMN_MAX);
    });

    it('should boost sender karma by 0.2 when signal sent', async () => {
      mockSendHappyPath();

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(mockPrismaService.profile.updateMany).toHaveBeenCalledWith(
        incrementCall(SENDER_ID, 0.2)
      );
    });

    it('should boost receiver karma by 0.5 when signal received', async () => {
      mockSendHappyPath();

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(mockPrismaService.profile.updateMany).toHaveBeenCalledWith(
        incrementCall(RECEIVER_ID, 0.5)
      );
    });

    it('awards no karma to anyone when the sender account is under 7 days old', async () => {
      mockSendHappyPath();
      mockUsers({ ...activeUser, createdAt: new Date(Date.now() - 3 * DAY_MS) });

      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(result.success).toBe(true); // the signal itself is still delivered
      expect(mockPrismaService.syncSignal.create).toHaveBeenCalled();
      expect(mockPrismaService.profile.updateMany).not.toHaveBeenCalled();
    });

    it('awards karma from an account exactly at the age threshold', async () => {
      mockSendHappyPath();
      mockUsers({
        ...activeUser,
        createdAt: new Date(Date.now() - MIN_SENDER_ACCOUNT_AGE_DAYS * DAY_MS - 1000),
      });

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(mockPrismaService.profile.updateMany).toHaveBeenCalled();
    });

    it('awards no karma when the sender creation time is unknown', async () => {
      mockSendHappyPath();
      mockUsers({ ...activeUser, createdAt: undefined });

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(mockPrismaService.profile.updateMany).not.toHaveBeenCalled();
    });

    it('stops boosting the receiver once the daily cap of boosted signals is reached', async () => {
      mockSendHappyPath({ receivedLast24h: RECEIVER_DAILY_KARMA_SIGNAL_CAP });

      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(result.success).toBe(true); // the signal itself is still delivered
      const calls = mockPrismaService.profile.updateMany.mock.calls.map((c) => c[0].where.userId);
      expect(calls).toContain(SENDER_ID);
      expect(calls).not.toContain(RECEIVER_ID);
    });

    it('still boosts the receiver just under the daily cap', async () => {
      mockSendHappyPath({ receivedLast24h: RECEIVER_DAILY_KARMA_SIGNAL_CAP - 1 });

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(mockPrismaService.profile.updateMany).toHaveBeenCalledWith(
        incrementCall(RECEIVER_ID, 0.5)
      );
    });

    it('counts the receiver cap over a rolling 24h window', async () => {
      mockSendHappyPath();
      const before = Date.now();

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      const receivedCall = mockPrismaService.syncSignal.count.mock.calls
        .map((c) => c[0].where)
        .find((w: Record<string, unknown>) => 'toUserId' in w);
      expect(receivedCall.toUserId).toBe(RECEIVER_ID);
      const since = (receivedCall.createdAt.gte as Date).getTime();
      expect(Math.abs(before - DAY_MS - since)).toBeLessThan(5000);
    });

    it('clamps to the ceiling instead of incrementing past it', async () => {
      mockSendHappyPath();
      // The increment matches nothing (score within one boost of the ceiling): clamp path
      mockPrismaService.profile.updateMany
        .mockResolvedValueOnce({ count: 0 })
        .mockResolvedValue({ count: 1 });

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(mockPrismaService.profile.updateMany).toHaveBeenCalledWith({
        where: {
          userId: SENDER_ID,
          karmaScore: {
            gt: Number((KARMA_SIGNAL_CEILING - 0.2).toFixed(1)),
            lt: KARMA_SIGNAL_CEILING,
          },
        },
        data: { karmaScore: KARMA_SIGNAL_CEILING },
      });
    });

    it('never writes a value above the ceiling (7.0) or the Decimal(3,1) column max', async () => {
      mockSendHappyPath();
      mockPrismaService.profile.updateMany.mockResolvedValue({ count: 0 });

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      for (const [args] of mockPrismaService.profile.updateMany.mock.calls) {
        const set = args.data.karmaScore;
        if (typeof set === 'number') expect(set).toBeLessThanOrEqual(KARMA_SIGNAL_CEILING);
        else expect(args.where.karmaScore.lte).toBeLessThan(KARMA_SIGNAL_CEILING);
      }
    });

    it('does not fail the send when the karma update throws (e.g. overflow)', async () => {
      mockSendHappyPath();
      mockPrismaService.profile.updateMany.mockRejectedValue(new Error('numeric field overflow'));

      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(result.success).toBe(true);
      expect(result.signalId).toBe('signal-1');
    });

    it('does not apply any karma when the signal was rejected', async () => {
      mockSendHappyPath({ sentToday: 1 });

      await expectStatus(service.sendSignal(SENDER_ID, RECEIVER_ID, message), 429);

      expect(mockPrismaService.profile.updateMany).not.toHaveBeenCalled();
    });
  });
});

describe('SyncSignalService.acceptSignal (T-225)', () => {
  const SENDER = 'user-123';
  const RECEIVER = 'user-456';
  const SIGNAL_ID = 'sig-1';
  let service: SyncSignalService;

  const liveSignal = (over: Record<string, unknown> = {}) => ({
    id: SIGNAL_ID,
    fromUserId: SENDER,
    toUserId: RECEIVER,
    message: 'Love your hiking photo',
    targetType: 'photo',
    targetId: 'ph-1',
    expiresAt: new Date(Date.now() + DAY_MS),
    responded: false,
    readAt: null,
    createdAt: new Date('2026-11-30T10:00:00Z'),
    fromUser: { accountStatus: 'ACTIVE', deletedAt: null, profilePausedAt: null },
    ...over,
  });
  const receiverRow = {
    id: RECEIVER,
    accountStatus: 'ACTIVE',
    deletedAt: null,
    profilePausedAt: null,
  };

  /** Happy-path wiring; each test overrides what it needs. */
  function wire() {
    mockPrismaService.user.findUnique.mockResolvedValue(receiverRow);
    mockPrismaService.syncSignal.findUnique.mockResolvedValue(liveSignal());
    mockPrismaService.block.findFirst.mockResolvedValue(null);
    mockPrismaService.match.findUnique.mockResolvedValue(null);
    mockPrismaService.match.create.mockResolvedValue({ id: 'm-1', status: 'ACTIVE' });
    mockPrismaService.conversation.upsert.mockResolvedValue({ id: 'c-1' });
    mockPrismaService.syncSignal.update.mockResolvedValue({});
    mockPrismaService.photo.findMany.mockResolvedValue([
      { id: 'ph-1', url: 'https://cdn/a.jpg', profile: { userId: RECEIVER } },
    ]);
    mockPrismaService.profilePrompt.findMany.mockResolvedValue([]);
  }

  async function expectNotFound(promise: Promise<unknown>) {
    const e = await expectStatus(promise, 404);
    expect(e.message).toBe('Sync Signal not found');
  }
  function expectNothingWritten() {
    expect(mockPrismaService.match.create).not.toHaveBeenCalled();
    expect(mockPrismaService.conversation.upsert).not.toHaveBeenCalled();
    expect(mockPrismaService.syncSignal.update).not.toHaveBeenCalled();
    expect(mockNotifications.notifyNewMatch).not.toHaveBeenCalled();
  }

  beforeEach(async () => {
    jest.resetAllMocks();
    mockPrismaService.$transaction.mockImplementation(
      (fn: (tx: typeof mockPrismaService) => unknown) => asPromise(() => fn(mockPrismaService))
    );
    mockNotifications.notifyNewMatch.mockResolvedValue(undefined);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SyncSignalService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: NotificationsService, useValue: mockNotifications },
      ],
    }).compile();
    service = module.get(SyncSignalService);
    wire();
  });

  it('AC1: the receiver creates an ACTIVE match + conversation, marks the signal responded/read, gets the context', async () => {
    const result = await service.acceptSignal(RECEIVER, SIGNAL_ID);

    expect(result).toEqual({
      success: true,
      matchId: 'm-1',
      conversationId: 'c-1',
      openingContext: {
        fromUserId: SENDER,
        note: 'Love your hiking photo',
        target: { type: 'photo', id: 'ph-1' },
        item: { type: 'photo', url: 'https://cdn/a.jpg' },
        source: 'signal',
      },
    });
    const created = mockPrismaService.match.create.mock.calls[0]![0];
    expect(created.data).toEqual({
      user1: { connect: { id: SENDER } },
      user2: { connect: { id: RECEIVER } },
    });
    expect(mockPrismaService.conversation.upsert.mock.calls[0]![0].where).toEqual({
      matchId: 'm-1',
    });
    const upd = mockPrismaService.syncSignal.update.mock.calls[0]![0];
    expect(upd.where).toEqual({ id: SIGNAL_ID });
    expect(upd.data).toMatchObject({ responded: true, isRead: true });
    expect(upd.data.readAt).toBeInstanceOf(Date);
    // spends no daily like and no signal
    expect(mockPrismaService.syncSignal.count).not.toHaveBeenCalled();
  });

  it('AC1: orders the pair ids when the receiver sorts first', async () => {
    mockPrismaService.syncSignal.findUnique.mockResolvedValue(
      liveSignal({ fromUserId: 'user-900', toUserId: 'user-100' })
    );
    mockPrismaService.user.findUnique.mockResolvedValue({ ...receiverRow, id: 'user-100' });

    await service.acceptSignal('user-100', SIGNAL_ID);

    expect(mockPrismaService.match.create.mock.calls[0]![0].data).toEqual({
      user1: { connect: { id: 'user-100' } },
      user2: { connect: { id: 'user-900' } },
    });
  });

  it('AC1: orders the pair ids by code unit, not by locale', async () => {
    // localeCompare puts 'user-é' first; the stored pair must match the default sort.
    mockPrismaService.syncSignal.findUnique.mockResolvedValue(
      liveSignal({ fromUserId: 'user-é', toUserId: 'user-f' })
    );
    mockPrismaService.user.findUnique.mockResolvedValue({ ...receiverRow, id: 'user-f' });

    await service.acceptSignal('user-f', SIGNAL_ID);

    expect(mockPrismaService.match.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { user1Id_user2Id: { user1Id: 'user-f', user2Id: 'user-é' } },
      })
    );
    expect(mockPrismaService.match.create.mock.calls[0]![0].data).toEqual({
      user1: { connect: { id: 'user-f' } },
      user2: { connect: { id: 'user-é' } },
    });
  });

  it('AC4: the new-match gate (Your Turn cap) runs for a new match and its 409 writes nothing', async () => {
    const gate = jest
      .fn()
      .mockRejectedValue(Object.assign(new ConflictException('cap'), { code: 'YOUR_TURN_LIMIT' }));
    await expectStatus(service.acceptSignal(RECEIVER, SIGNAL_ID, { beforeNewMatch: gate }), 409);
    expect(gate).toHaveBeenCalledTimes(1);
    expectNothingWritten();
  });

  it('AC5: a repeat accept of an ACTIVE match skips the new-match gate and returns the same ids', async () => {
    mockPrismaService.match.findUnique.mockResolvedValue({ id: 'm-1', status: 'ACTIVE' });
    const gate = jest.fn().mockRejectedValue(new ConflictException('cap'));

    const result = await service.acceptSignal(RECEIVER, SIGNAL_ID, { beforeNewMatch: gate });

    expect(gate).not.toHaveBeenCalled();
    expect(result).toMatchObject({ matchId: 'm-1', conversationId: 'c-1' });
    expect(mockPrismaService.match.create).not.toHaveBeenCalled();
  });

  it('AC4: a paused receiver gets PROFILE_PAUSED before the new-match gate', async () => {
    mockPrismaService.user.findUnique.mockResolvedValue({
      ...receiverRow,
      profilePausedAt: new Date(),
    });
    const gate = jest.fn();
    await expectStatus(service.acceptSignal(RECEIVER, SIGNAL_ID, { beforeNewMatch: gate }), 409);
    expect(gate).not.toHaveBeenCalled();
  });

  it('AC2: the sender cannot accept their own signal (404)', async () => {
    mockPrismaService.user.findUnique.mockResolvedValue({ ...receiverRow, id: SENDER });
    await expectNotFound(service.acceptSignal(SENDER, SIGNAL_ID));
    expectNothingWritten();
  });

  it('AC2: a third user cannot accept (404)', async () => {
    mockPrismaService.user.findUnique.mockResolvedValue({ ...receiverRow, id: 'user-777' });
    await expectNotFound(service.acceptSignal('user-777', SIGNAL_ID));
    expectNothingWritten();
  });

  it('AC2: unknown id and expired signal give the same 404', async () => {
    mockPrismaService.syncSignal.findUnique.mockResolvedValue(null);
    await expectNotFound(service.acceptSignal(RECEIVER, 'nope'));
    mockPrismaService.syncSignal.findUnique.mockResolvedValue(
      liveSignal({ expiresAt: new Date(Date.now() - 1000) })
    );
    await expectNotFound(service.acceptSignal(RECEIVER, SIGNAL_ID));
    expectNothingWritten();
  });

  it.each([
    ['not ACTIVE', { accountStatus: 'SUSPENDED', deletedAt: null, profilePausedAt: null }],
    ['deleted', { accountStatus: 'ACTIVE', deletedAt: new Date(), profilePausedAt: null }],
    ['paused', { accountStatus: 'ACTIVE', deletedAt: null, profilePausedAt: new Date() }],
  ])('AC3: a sender who is %s gives 404, nothing written', async (_n, fromUser) => {
    mockPrismaService.syncSignal.findUnique.mockResolvedValue(liveSignal({ fromUser }));
    await expectNotFound(service.acceptSignal(RECEIVER, SIGNAL_ID));
    expectNothingWritten();
  });

  it('AC3: a block (either direction) before the transaction gives 404', async () => {
    mockPrismaService.block.findFirst.mockResolvedValue({ id: 'b-1' });
    await expectNotFound(service.acceptSignal(RECEIVER, SIGNAL_ID));
    const where = mockPrismaService.block.findFirst.mock.calls[0]![0].where;
    expect(where.OR).toEqual([
      { blockerUserId: SENDER, blockedUserId: RECEIVER },
      { blockerUserId: RECEIVER, blockedUserId: SENDER },
    ]);
    expectNothingWritten();
  });

  it('AC3: a block landing between the first check and the write writes no match', async () => {
    mockPrismaService.block.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'b-late' });
    await expectNotFound(service.acceptSignal(RECEIVER, SIGNAL_ID));
    expectNothingWritten();
  });

  it('AC4: a paused receiver gets 409 PROFILE_PAUSED, nothing written', async () => {
    mockPrismaService.user.findUnique.mockResolvedValue({
      ...receiverRow,
      profilePausedAt: new Date(),
    });
    const e = await expectStatus(service.acceptSignal(RECEIVER, SIGNAL_ID), 409);
    expect((e.getResponse() as { code: string }).code).toBe('PROFILE_PAUSED');
    expectNothingWritten();
  });

  it.each([
    ['not ACTIVE', { accountStatus: 'SUSPENDED', deletedAt: null }],
    ['deleted', { accountStatus: 'ACTIVE', deletedAt: new Date() }],
  ])('AC4: a receiver who is %s gets 403', async (_n, over) => {
    mockPrismaService.user.findUnique.mockResolvedValue({ ...receiverRow, ...over });
    await expectStatus(service.acceptSignal(RECEIVER, SIGNAL_ID), 403);
    expectNothingWritten();
  });

  it.each(['BLOCKED', 'UNMATCHED'])(
    'AC5: an existing %s match is not revived (404)',
    async (status) => {
      mockPrismaService.match.findUnique.mockResolvedValue({ id: 'm-old', status });
      await expectNotFound(service.acceptSignal(RECEIVER, SIGNAL_ID));
      expectNothingWritten();
    }
  );

  it('AC5: accepting twice returns the same ids; push only for the new match', async () => {
    const first = await service.acceptSignal(RECEIVER, SIGNAL_ID);
    expect(mockNotifications.notifyNewMatch).toHaveBeenCalledTimes(1);
    expect(mockNotifications.notifyNewMatch).toHaveBeenCalledWith(SENDER, RECEIVER, 'm-1');

    mockPrismaService.match.findUnique.mockResolvedValue({ id: 'm-1', status: 'ACTIVE' });
    mockPrismaService.syncSignal.findUnique.mockResolvedValue(
      liveSignal({ responded: true, readAt: new Date() })
    );
    const second = await service.acceptSignal(RECEIVER, SIGNAL_ID);

    expect(second.matchId).toBe(first.matchId);
    expect(second.conversationId).toBe(first.conversationId);
    expect(mockNotifications.notifyNewMatch).toHaveBeenCalledTimes(1);
    // an already answered signal is not rewritten
    expect(mockPrismaService.syncSignal.update).toHaveBeenCalledTimes(1);
  });

  it('AC5: a push failure never fails the accept', async () => {
    mockNotifications.notifyNewMatch.mockRejectedValue(new Error('expo down'));
    await expect(service.acceptSignal(RECEIVER, SIGNAL_ID)).resolves.toMatchObject({
      success: true,
    });
  });

  it('AC5: a P2002 race on match/conversation resolves to the existing rows, not a 500', async () => {
    let calls = 0;
    mockPrismaService.$transaction.mockImplementation(
      (fn: (tx: typeof mockPrismaService) => unknown) =>
        asPromise(() => {
          calls += 1;
          if (calls === 1) throw Object.assign(new Error('unique'), { code: 'P2002' });
          return fn(mockPrismaService);
        })
    );
    mockPrismaService.match.findUnique.mockResolvedValue({ id: 'm-1', status: 'ACTIVE' });
    await expect(service.acceptSignal(RECEIVER, SIGNAL_ID)).resolves.toMatchObject({
      matchId: 'm-1',
    });
    expect(calls).toBe(2);
    // the request that lost the race found the existing match: it never pushes a second time
    expect(mockNotifications.notifyNewMatch).not.toHaveBeenCalled();
  });

  it("AC6: an item that is gone or not the receiver's is left out of the context", async () => {
    mockPrismaService.photo.findMany.mockResolvedValue([
      { id: 'ph-1', url: 'https://cdn/x.jpg', profile: { userId: 'someone-else' } },
    ]);
    const result = await service.acceptSignal(RECEIVER, SIGNAL_ID);
    expect(result.openingContext).toEqual({
      fromUserId: SENDER,
      note: 'Love your hiking photo',
      target: { type: 'photo', id: 'ph-1' },
      source: 'signal',
    });
  });

  it('AC6: a whole-profile signal has a note, no target', async () => {
    mockPrismaService.syncSignal.findUnique.mockResolvedValue(
      liveSignal({ targetType: null, targetId: null })
    );
    const result = await service.acceptSignal(RECEIVER, SIGNAL_ID);
    expect(result.openingContext).toMatchObject({ note: 'Love your hiking photo', target: null });
    expect(result.openingContext?.source).toBe('signal');
  });
});
