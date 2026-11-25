/**
 * Sync Signal Service Tests
 *
 * Sync Signal = BeSync's enhanced "Super Like"
 * Features: 1 FREE/day, mandatory "Why" message, bounded Karma boost
 * Security: same target guards as discovery likes (block / status), verified sender,
 * karma farming caps.
 *
 * @module SyncSignalService
 */

import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  KARMA_SIGNAL_CEILING,
  RECEIVER_DAILY_KARMA_SIGNAL_CAP,
  SyncSignalService,
} from './sync-signal.service';
import { PrismaService } from '../../../common/prisma/prisma.service';

const SENDER_ID = 'user-123';
const RECEIVER_ID = 'user-456';

// Mock PrismaService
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
  },
  profile: {
    updateMany: jest.fn(),
  },
};

const activeUser = {
  accountStatus: 'ACTIVE',
  deletedAt: null,
  emailVerified: true,
  phoneVerified: false,
};

/** Wire user.findUnique: sender and receiver rows by id. */
function mockUsers(
  sender: Record<string, unknown> | null = activeUser,
  receiver: Record<string, unknown> | null = activeUser,
) {
  mockPrismaService.user.findUnique.mockImplementation(
    async ({ where }: { where: { id: string } }) =>
      where.id === SENDER_ID ? sender : where.id === RECEIVER_ID ? receiver : null,
  );
}

/** count() serves both "sent today" (fromUserId) and "received in 24h" (toUserId). */
function mockCounts(sentToday: number, receivedLast24h = 0) {
  mockPrismaService.syncSignal.count.mockImplementation(
    async ({ where }: { where: Record<string, unknown> }) =>
      'fromUserId' in where ? sentToday : receivedLast24h,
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

describe('SyncSignalService', () => {
  let service: SyncSignalService;

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SyncSignalService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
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

      expect(result.success).toBe(true);
      expect(result.signalId).toBe('signal-1');
      expect(mockPrismaService.syncSignal.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          fromUserId: SENDER_ID,
          toUserId: RECEIVER_ID,
          message,
        }),
      });
    });

    it('should store the trimmed message', async () => {
      mockSendHappyPath();

      await service.sendSignal(SENDER_ID, RECEIVER_ID, `   ${message}   `);

      expect(mockPrismaService.syncSignal.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ message }),
      });
    });

    it('should reject signal without message', async () => {
      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, '');

      expect(result.success).toBe(false);
      expect(result.error).toContain('message is required');
    });

    it('should reject a whitespace-only message', async () => {
      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, '           ');

      expect(result.success).toBe(false);
      expect(result.error).toContain('message is required');
      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
    });

    it('should reject signal with message under 10 characters', async () => {
      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, 'Hi');

      expect(result.success).toBe(false);
      expect(result.error).toContain('10 characters');
    });

    it('should reject a message over 500 characters', async () => {
      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, 'x'.repeat(501));

      expect(result.success).toBe(false);
      expect(result.error).toContain('500 characters');
      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
    });

    it('should accept a message of exactly 500 characters', async () => {
      mockSendHappyPath();

      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, 'x'.repeat(500));

      expect(result.success).toBe(true);
    });

    it('should enforce daily limit for free users', async () => {
      mockSendHappyPath({ sentToday: 1 }); // Already sent 1 today

      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, message, false);

      expect(result.success).toBe(false);
      expect(result.error).toContain('daily limit');
      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
    });

    it('should allow premium users to send multiple signals', async () => {
      mockSendHappyPath({ sentToday: 3 }); // Already sent 3 today

      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, message, true);

      expect(result.success).toBe(true);
      expect(result.remainingToday).toBe(1); // 5 - 3 - 1
    });

    it('should stop premium users at 5 per day', async () => {
      mockSendHappyPath({ sentToday: 5 });

      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, message, true);

      expect(result.success).toBe(false);
      expect(result.error).toContain('daily limit of 5');
    });

    it('should prevent duplicate signals to same user', async () => {
      mockSendHappyPath();
      mockPrismaService.syncSignal.findFirst.mockResolvedValue({
        id: 'existing-signal',
        fromUserId: SENDER_ID,
        toUserId: RECEIVER_ID,
      });

      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(result.success).toBe(false);
      expect(result.error).toContain('already sent');
    });

    it('should report a duplicate when a concurrent send wins the unique constraint', async () => {
      mockSendHappyPath();
      mockPrismaService.syncSignal.create.mockRejectedValue({ code: 'P2002' });

      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(result.success).toBe(false);
      expect(result.error).toContain('already sent');
      expect(mockPrismaService.profile.updateMany).not.toHaveBeenCalled();
    });

    it('should return a generic failure for other create errors', async () => {
      mockSendHappyPath();
      mockPrismaService.syncSignal.create.mockRejectedValue(new Error('db down'));

      const result = await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Failed to send');
    });
  });

  describe('sendSignal target guards (parity with discovery likeProfile)', () => {
    const message = 'I love your hiking photos!';

    it('rejects signalling yourself with 400 before touching the database', async () => {
      await expect(
        service.sendSignal(SENDER_ID, SENDER_ID, message),
      ).rejects.toThrow(BadRequestException);

      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
      expect(mockPrismaService.user.findUnique).not.toHaveBeenCalled();
    });

    it('returns 404 when the target user does not exist', async () => {
      mockSendHappyPath();
      mockUsers(activeUser, null);

      await expect(
        service.sendSignal(SENDER_ID, RECEIVER_ID, message),
      ).rejects.toThrow(new NotFoundException('User not found'));

      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
    });

    it.each(['SUSPENDED', 'BANNED', 'DEACTIVATED', 'PENDING'])(
      'returns 404 when the target account is %s',
      async (accountStatus) => {
        mockSendHappyPath();
        mockUsers(activeUser, { ...activeUser, accountStatus });

        await expect(
          service.sendSignal(SENDER_ID, RECEIVER_ID, message),
        ).rejects.toThrow(NotFoundException);

        expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
      },
    );

    it('returns 404 when the target account is deleted', async () => {
      mockSendHappyPath();
      mockUsers(activeUser, { ...activeUser, deletedAt: new Date() });

      await expect(
        service.sendSignal(SENDER_ID, RECEIVER_ID, message),
      ).rejects.toThrow(NotFoundException);
    });

    it('returns the same 404 when the sender blocked the target', async () => {
      mockSendHappyPath();
      mockPrismaService.block.findFirst.mockResolvedValue({ id: 'block-1' });

      await expect(
        service.sendSignal(SENDER_ID, RECEIVER_ID, message),
      ).rejects.toThrow(new NotFoundException('User not found'));

      expect(mockPrismaService.syncSignal.create).not.toHaveBeenCalled();
      expect(mockPrismaService.profile.updateMany).not.toHaveBeenCalled();
    });

    it('checks the block in both directions', async () => {
      mockSendHappyPath();
      mockPrismaService.block.findFirst.mockResolvedValue({ id: 'block-1' });

      await expect(
        service.sendSignal(SENDER_ID, RECEIVER_ID, message),
      ).rejects.toThrow(NotFoundException);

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

      await expect(
        service.sendSignal(SENDER_ID, RECEIVER_ID, message),
      ).rejects.toThrow(
        new ForbiddenException('Verify your email or phone number before sending Sync Signals'),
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

      await expect(
        service.sendSignal(SENDER_ID, RECEIVER_ID, message),
      ).rejects.toThrow(ForbiddenException);
    });

    it('returns 403 when the sender row is gone', async () => {
      mockSendHappyPath();
      mockUsers(null);

      await expect(
        service.sendSignal(SENDER_ID, RECEIVER_ID, message),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('getReceivedSignals', () => {
    const userId = 'user-456';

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

      expect(result.length).toBe(1);
      expect(result[0]?.message).toBe('Great profile!');
    });

    it('filters out inactive/deleted senders and blocked pairs in both directions', async () => {
      mockPrismaService.syncSignal.findMany.mockResolvedValue([]);

      await service.getReceivedSignals(userId);

      const args = mockPrismaService.syncSignal.findMany.mock.calls[0]![0];
      expect(args.where.toUserId).toBe(userId);
      expect(args.where.fromUser).toEqual({
        accountStatus: 'ACTIVE',
        deletedAt: null,
        // the sender blocked the receiver
        blocks: { none: { blockedUserId: userId } },
        // the receiver blocked the sender
        blockedBy: { none: { blockerUserId: userId } },
      });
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

    it('should boost sender karma by 0.2 when signal sent', async () => {
      mockSendHappyPath();

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(mockPrismaService.profile.updateMany).toHaveBeenCalledWith(
        incrementCall(SENDER_ID, 0.2),
      );
    });

    it('should boost receiver karma by 0.5 when signal received', async () => {
      mockSendHappyPath();

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(mockPrismaService.profile.updateMany).toHaveBeenCalledWith(
        incrementCall(RECEIVER_ID, 0.5),
      );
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
        incrementCall(RECEIVER_ID, 0.5),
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
      expect(Math.abs(before - 24 * 60 * 60 * 1000 - since)).toBeLessThan(5000);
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
          karmaScore: { gt: Number((KARMA_SIGNAL_CEILING - 0.2).toFixed(1)), lt: KARMA_SIGNAL_CEILING },
        },
        data: { karmaScore: KARMA_SIGNAL_CEILING },
      });
    });

    it('never targets a value above the Decimal(3,1) column max', async () => {
      mockSendHappyPath();
      mockPrismaService.profile.updateMany.mockResolvedValue({ count: 0 });

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      const writes = mockPrismaService.profile.updateMany.mock.calls.map((c) => c[0].data.karmaScore);
      for (const w of writes) {
        const target = typeof w === 'number' ? w : null;
        if (target !== null) expect(target).toBeLessThanOrEqual(99.9);
      }
      expect(KARMA_SIGNAL_CEILING).toBeLessThanOrEqual(99.9);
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

      await service.sendSignal(SENDER_ID, RECEIVER_ID, message);

      expect(mockPrismaService.profile.updateMany).not.toHaveBeenCalled();
    });
  });
});
