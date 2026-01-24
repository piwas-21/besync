/**
 * Sync Signal Service Tests (TDD)
 *
 * Tests written FIRST following TDD methodology.
 * Sync Signal = BeSync's enhanced "Super Like"
 * Features: 1 FREE/day, mandatory "Why" message, Karma boost
 *
 * @module SyncSignalService
 */

import { Test, TestingModule } from '@nestjs/testing';
import { SyncSignalService, SignalResult } from './sync-signal.service';
import { PrismaService } from '../../../common/prisma/prisma.service';

// Mock PrismaService
const mockPrismaService = {
  syncSignal: {
    create: jest.fn(),
    findFirst: jest.fn(),
    count: jest.fn(),
    findMany: jest.fn(),
  },
  profile: {
    update: jest.fn(),
  },
};

describe('SyncSignalService', () => {
  let service: SyncSignalService;
  let prismaService: PrismaService;

  beforeEach(async () => {
    jest.clearAllMocks();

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
    prismaService = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('sendSignal', () => {
    const senderId = 'user-123';
    const receiverId = 'user-456';
    const message = 'I love your hiking photos!';

    it('should send a Sync Signal with mandatory message', async () => {
      mockPrismaService.syncSignal.count.mockResolvedValue(0); // No signals sent today
      mockPrismaService.syncSignal.findFirst.mockResolvedValue(null); // No existing signal
      mockPrismaService.syncSignal.create.mockResolvedValue({
        id: 'signal-1',
        fromUserId: senderId,
        toUserId: receiverId,
        message,
        createdAt: new Date(),
      });

      const result = await service.sendSignal(senderId, receiverId, message);

      expect(result.success).toBe(true);
      expect(result.signalId).toBe('signal-1');
      expect(mockPrismaService.syncSignal.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          fromUserId: senderId,
          toUserId: receiverId,
          message,
        }),
      });
    });

    it('should reject signal without message', async () => {
      const result = await service.sendSignal(senderId, receiverId, '');

      expect(result.success).toBe(false);
      expect(result.error).toContain('message is required');
    });

    it('should reject signal with message under 10 characters', async () => {
      const result = await service.sendSignal(senderId, receiverId, 'Hi');

      expect(result.success).toBe(false);
      expect(result.error).toContain('10 characters');
    });

    it('should enforce daily limit for free users', async () => {
      mockPrismaService.syncSignal.count.mockResolvedValue(1); // Already sent 1 today

      const result = await service.sendSignal(senderId, receiverId, message, false);

      expect(result.success).toBe(false);
      expect(result.error).toContain('daily limit');
    });

    it('should allow premium users to send multiple signals', async () => {
      mockPrismaService.syncSignal.count.mockResolvedValue(3); // Already sent 3 today
      mockPrismaService.syncSignal.findFirst.mockResolvedValue(null);
      mockPrismaService.syncSignal.create.mockResolvedValue({
        id: 'signal-2',
        fromUserId: senderId,
        toUserId: receiverId,
        message,
        createdAt: new Date(),
      });

      const result = await service.sendSignal(senderId, receiverId, message, true);

      expect(result.success).toBe(true);
    });

    it('should prevent duplicate signals to same user', async () => {
      mockPrismaService.syncSignal.count.mockResolvedValue(0);
      mockPrismaService.syncSignal.findFirst.mockResolvedValue({
        id: 'existing-signal',
        fromUserId: senderId,
        toUserId: receiverId,
      });

      const result = await service.sendSignal(senderId, receiverId, message);

      expect(result.success).toBe(false);
      expect(result.error).toContain('already sent');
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
    const senderId = 'user-123';
    const receiverId = 'user-456';
    const message = 'Your travel photos are amazing!';

    it('should boost sender karma by 0.2 when signal sent', async () => {
      mockPrismaService.syncSignal.count.mockResolvedValue(0);
      mockPrismaService.syncSignal.findFirst.mockResolvedValue(null);
      mockPrismaService.syncSignal.create.mockResolvedValue({
        id: 'signal-1',
        fromUserId: senderId,
        toUserId: receiverId,
        message,
        createdAt: new Date(),
      });

      await service.sendSignal(senderId, receiverId, message);

      expect(mockPrismaService.profile.update).toHaveBeenCalledWith({
        where: { userId: senderId },
        data: { karmaScore: { increment: 0.2 } },
      });
    });

    it('should boost receiver karma by 0.5 when signal received', async () => {
      mockPrismaService.syncSignal.count.mockResolvedValue(0);
      mockPrismaService.syncSignal.findFirst.mockResolvedValue(null);
      mockPrismaService.syncSignal.create.mockResolvedValue({
        id: 'signal-1',
        fromUserId: senderId,
        toUserId: receiverId,
        message,
        createdAt: new Date(),
      });

      await service.sendSignal(senderId, receiverId, message);

      expect(mockPrismaService.profile.update).toHaveBeenCalledWith({
        where: { userId: receiverId },
        data: { karmaScore: { increment: 0.5 } },
      });
    });
  });
});
