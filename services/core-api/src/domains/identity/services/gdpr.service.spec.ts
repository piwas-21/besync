/**
 * GDPR Service - Unit Tests
 *
 * R4: Service layer tests for GDPR data export, deletion, and consent.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { GdprService } from '../services/gdpr.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { AuthService } from './auth.service';

const mockUser = {
  id: 'user-123',
  email: 'test@besync.app',
  phoneNumber: '+31612345678',
  emailVerified: true,
  phoneVerified: false,
  accountStatus: 'ACTIVE' as const,
  subscriptionTier: 'FREE' as const,
  subscriptionExpires: null,
  createdAt: new Date('2026-01-01'),
  updatedAt: new Date('2026-02-07'),
  profile: {
    id: 'user-123',
    userId: 'user-123',
    displayName: 'Test User',
    dateOfBirth: new Date('1995-06-15'),
    gender: 'MALE',
    bio: 'Hello world',
    datingMode: 'OPEN_TO_EITHER',
    karmaScore: 1050,
  },
};

const mockPrisma = {
  user: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  like: {
    findMany: jest.fn(),
  },
  block: {
    findMany: jest.fn(),
  },
  profile: {
    findUnique: jest.fn(),
  },
  subscription: {
    findMany: jest.fn(),
  },
  deviceToken: {
    findMany: jest.fn(),
    deleteMany: jest.fn(),
  },
  notificationPreference: {
    findUnique: jest.fn(),
    deleteMany: jest.fn(),
  },
};

const mockAuthService = { revokeAllSessions: jest.fn() };

describe('GdprService', () => {
  let service: GdprService;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockAuthService.revokeAllSessions.mockResolvedValue(undefined);
    mockPrisma.subscription.findMany.mockResolvedValue([]);
    mockPrisma.deviceToken.findMany.mockResolvedValue([]);
    mockPrisma.deviceToken.deleteMany.mockResolvedValue({ count: 0 });
    mockPrisma.notificationPreference.findUnique.mockResolvedValue(null);
    mockPrisma.notificationPreference.deleteMany.mockResolvedValue({ count: 0 });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GdprService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuthService, useValue: mockAuthService },
      ],
    }).compile();

    service = module.get<GdprService>(GdprService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ============================================
  // GET USER DATA (Art. 15)
  // ============================================
  describe('getUserData', () => {
    it('should return all user data in structured format', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      mockPrisma.like.findMany.mockResolvedValue([]);
      mockPrisma.block.findMany.mockResolvedValue([]);
      mockPrisma.profile.findUnique.mockResolvedValue({ ...mockUser.profile, photos: [] });

      const result = await service.getUserData('user-123');

      expect(result).toHaveProperty('exportedAt');
      expect(result).toHaveProperty('gdprArticle', 'Art. 15 / Art. 20');
      expect(result).toHaveProperty('user');
      expect(result).toHaveProperty('profile');
      expect(result).toHaveProperty('interactions');
      expect(result).toHaveProperty('photos');
    });

    it('should include sent and received likes', async () => {
      const sentLikes = [
        { fromUserId: 'user-123', toUserId: 'user-456', createdAt: new Date(), expiresAt: new Date() },
      ];
      const receivedLikes = [
        { fromUserId: 'user-789', toUserId: 'user-123', createdAt: new Date(), expiresAt: new Date() },
      ];
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      mockPrisma.like.findMany
        .mockResolvedValueOnce(sentLikes)
        .mockResolvedValueOnce(receivedLikes);
      mockPrisma.block.findMany.mockResolvedValue([]);
      mockPrisma.profile.findUnique.mockResolvedValue({ ...mockUser.profile, photos: [] });

      const result = await service.getUserData('user-123') as any;

      expect(result.interactions.sentLikes).toHaveLength(1);
      expect(result.interactions.receivedLikes).toHaveLength(1);
    });

    it('should include blocked users', async () => {
      const blocks = [
        { blockerUserId: 'user-123', blockedUserId: 'user-bad', createdAt: new Date() },
      ];
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      mockPrisma.like.findMany.mockResolvedValue([]);
      mockPrisma.block.findMany.mockResolvedValue(blocks);
      mockPrisma.profile.findUnique.mockResolvedValue({ ...mockUser.profile, photos: [] });

      const result = await service.getUserData('user-123') as any;

      expect(result.interactions.blockedUsers).toHaveLength(1);
      expect(result.interactions.blockedUsers[0].blockedUserId).toBe('user-bad');
    });

    it('should include subscription (premium pass) rows', async () => {
      const start = new Date('2026-11-01');
      const end = new Date('2026-12-01');
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      mockPrisma.like.findMany.mockResolvedValue([]);
      mockPrisma.block.findMany.mockResolvedValue([]);
      mockPrisma.profile.findUnique.mockResolvedValue({ ...mockUser.profile, photos: [] });
      mockPrisma.subscription.findMany.mockResolvedValue([
        {
          id: 'sub-1',
          userId: 'user-123',
          tier: 'MONTHLY',
          status: 'ACTIVE',
          store: 'APP_STORE',
          productId: 'premium_1m',
          storeTransactionId: 'tx-1',
          environment: 'PRODUCTION',
          startDate: start,
          endDate: end,
          totalDays: 30,
          remainingDays: 30,
          isFrozen: false,
          frozenAt: null,
          freezeCount: 0,
          autoRenewalEnabled: false,
          amount: { toString: () => '4.99' },
          currency: 'EUR',
          createdAt: start,
        },
      ]);

      const result = await service.getUserData('user-123') as any;

      expect(mockPrisma.subscription.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'user-123' } }),
      );
      expect(result.subscriptions).toHaveLength(1);
      expect(result.subscriptions[0]).toMatchObject({
        tier: 'MONTHLY',
        status: 'ACTIVE',
        store: 'APP_STORE',
        productId: 'premium_1m',
        storeTransactionId: 'tx-1',
        amount: '4.99',
        currency: 'EUR',
      });
      expect(result.subscriptions[0]).not.toHaveProperty('userId');
    });

    it('should export an empty subscriptions list when the user never purchased', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      mockPrisma.like.findMany.mockResolvedValue([]);
      mockPrisma.block.findMany.mockResolvedValue([]);
      mockPrisma.profile.findUnique.mockResolvedValue({ ...mockUser.profile, photos: [] });

      const result = await service.getUserData('user-123') as any;

      expect(result.subscriptions).toEqual([]);
    });

    it('should export device tokens and notification preferences', async () => {
      const registered = new Date('2026-11-01');
      const seen = new Date('2026-11-20');
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      mockPrisma.like.findMany.mockResolvedValue([]);
      mockPrisma.block.findMany.mockResolvedValue([]);
      mockPrisma.profile.findUnique.mockResolvedValue({ ...mockUser.profile, photos: [] });
      mockPrisma.deviceToken.findMany.mockResolvedValue([
        {
          id: 'd1',
          userId: 'user-123',
          token: 'ExponentPushToken[abc]',
          platform: 'ios',
          createdAt: registered,
          lastSeenAt: seen,
        },
      ]);
      mockPrisma.notificationPreference.findUnique.mockResolvedValue({
        userId: 'user-123',
        newMatch: true,
        newMessage: false,
      });

      const result = (await service.getUserData('user-123')) as any;

      expect(mockPrisma.deviceToken.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'user-123' } }),
      );
      expect(result.notifications.preferences).toEqual({ newMatch: true, newMessage: false });
      expect(result.notifications.devices).toEqual([
        {
          token: 'ExponentPushToken[abc]',
          platform: 'ios',
          registeredAt: registered,
          lastSeenAt: seen,
        },
      ]);
      expect(result.notifications.devices[0]).not.toHaveProperty('userId');
    });

    it('should export default preferences (all on) when none are stored', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      mockPrisma.like.findMany.mockResolvedValue([]);
      mockPrisma.block.findMany.mockResolvedValue([]);
      mockPrisma.profile.findUnique.mockResolvedValue({ ...mockUser.profile, photos: [] });

      const result = (await service.getUserData('user-123')) as any;

      expect(result.notifications).toEqual({
        preferences: { newMatch: true, newMessage: true },
        devices: [],
      });
    });

    it('should throw NotFoundException when user not found', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getUserData('nonexistent')).rejects.toThrow(NotFoundException);
    });

    it('should handle user without profile', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ ...mockUser, profile: null });
      mockPrisma.like.findMany.mockResolvedValue([]);
      mockPrisma.block.findMany.mockResolvedValue([]);
      mockPrisma.profile.findUnique.mockResolvedValue(null);

      const result = await service.getUserData('user-123') as any;

      expect(result.profile).toBeNull();
      expect(result.photos).toEqual([]);
    });
  });

  // ============================================
  // REQUEST DATA EXPORT (Art. 20)
  // ============================================
  describe('requestDataExport', () => {
    it('should return queued export request', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);

      const result = await service.requestDataExport('user-123');

      expect(result.status).toBe('QUEUED');
      expect(result.requestId).toContain('export_user-123');
      expect(result.estimatedReadyAt).toBeInstanceOf(Date);
    });

    it('should throw NotFoundException when user not found', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.requestDataExport('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  // ============================================
  // ACCOUNT DELETION (Art. 17)
  // ============================================
  describe('requestAccountDeletion', () => {
    it('should soft-delete user immediately', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      mockPrisma.user.update.mockResolvedValue({ ...mockUser, accountStatus: 'DELETED' });

      const result = await service.requestAccountDeletion('user-123');

      expect(result.success).toBe(true);
      expect(result.scheduledAt).toBeInstanceOf(Date);
      expect(result.completionDate).toBeInstanceOf(Date);
      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-123' },
        data: {
          accountStatus: 'DELETED',
          deletedAt: expect.any(Date),
        },
      });
    });

    it('should mark DELETED and revoke every session (tokenVersion, refresh tokens, sockets) in ONE transaction', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      const deleteUpdate = Promise.resolve({ ...mockUser, accountStatus: 'DELETED' });
      mockPrisma.user.update.mockReturnValue(deleteUpdate);

      await service.requestAccountDeletion('user-123');

      // the status update is handed to revokeAllSessions to run inside its transaction
      expect(mockAuthService.revokeAllSessions).toHaveBeenCalledWith('user-123', [deleteUpdate]);
      expect(mockPrisma.user.update).toHaveBeenCalledTimes(1);
    });

    it('should fail the deletion (and clear nothing else) when the revoke fails', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      mockPrisma.user.update.mockResolvedValue({});
      mockAuthService.revokeAllSessions.mockRejectedValue(new Error('tx failed'));

      await expect(service.requestAccountDeletion('user-123')).rejects.toThrow('tx failed');

      expect(mockPrisma.deviceToken.deleteMany).not.toHaveBeenCalled();
    });

    it('should not revoke anything when the user does not exist', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.requestAccountDeletion('nonexistent')).rejects.toThrow(NotFoundException);

      expect(mockAuthService.revokeAllSessions).not.toHaveBeenCalled();
    });

    it('should clear device tokens and notification preferences', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      mockPrisma.user.update.mockResolvedValue({ ...mockUser, accountStatus: 'DELETED' });

      await service.requestAccountDeletion('user-123');

      expect(mockPrisma.deviceToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-123' } });
      expect(mockPrisma.notificationPreference.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'user-123' },
      });
    });

    it('should not touch push data when the user does not exist', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.requestAccountDeletion('nonexistent')).rejects.toThrow(NotFoundException);

      expect(mockPrisma.deviceToken.deleteMany).not.toHaveBeenCalled();
      expect(mockPrisma.notificationPreference.deleteMany).not.toHaveBeenCalled();
    });

    it('should set 30-day completion date', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(mockUser);
      mockPrisma.user.update.mockResolvedValue({ ...mockUser, accountStatus: 'DELETED' });

      const result = await service.requestAccountDeletion('user-123');

      const daysDiff = (result.completionDate.getTime() - result.scheduledAt.getTime()) / (1000 * 60 * 60 * 24);
      expect(Math.round(daysDiff)).toBe(30);
    });

    it('should throw NotFoundException when user not found', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.requestAccountDeletion('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  // ============================================
  // CONSENT (Art. 7)
  // ============================================
  describe('recordConsent', () => {
    it('should record consent successfully', async () => {
      mockPrisma.user.update.mockResolvedValue(mockUser);

      const result = await service.recordConsent(
        'user-123',
        { privacyPolicy: true, termsOfService: true, dataProcessing: true },
        '192.168.1.1',
      );

      expect(result.success).toBe(true);
      expect(result.consentedAt).toBeInstanceOf(Date);
    });

    it('should accept optional marketing consent', async () => {
      mockPrisma.user.update.mockResolvedValue(mockUser);

      const result = await service.recordConsent(
        'user-123',
        { privacyPolicy: true, termsOfService: true, dataProcessing: true, marketingEmails: true },
        '10.0.0.1',
      );

      expect(result.success).toBe(true);
    });
  });
});
