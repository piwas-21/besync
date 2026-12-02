/**
 * NotificationSettingsService - unit tests (device tokens + preferences)
 */

import { NotificationSettingsService } from './notification-settings.service';

const TOKEN = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]';

const prisma = {
  deviceToken: { upsert: jest.fn(), deleteMany: jest.fn() },
  notificationPreference: { findUnique: jest.fn(), upsert: jest.fn() },
};

describe('NotificationSettingsService', () => {
  let service: NotificationSettingsService;

  beforeEach(() => {
    jest.resetAllMocks();
    service = new NotificationSettingsService(prisma as any);
  });

  describe('registerDevice', () => {
    it('upserts by token and moves it to the current user', async () => {
      prisma.deviceToken.upsert.mockResolvedValue({});

      const result = await service.registerDevice('u1', { token: TOKEN, platform: 'ios' });

      expect(result).toEqual({ registered: true });
      expect(prisma.deviceToken.upsert).toHaveBeenCalledWith({
        where: { token: TOKEN },
        update: { userId: 'u1', platform: 'ios', lastSeenAt: expect.any(Date) },
        create: { userId: 'u1', token: TOKEN, platform: 'ios' },
      });
    });
  });

  describe('removeDevice', () => {
    it("deletes only the caller's own token", async () => {
      prisma.deviceToken.deleteMany.mockResolvedValue({ count: 0 });

      await expect(service.removeDevice('u1', TOKEN)).resolves.toBeUndefined();

      expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
        where: { token: TOKEN, userId: 'u1' },
      });
    });
  });

  describe('getPreferences', () => {
    it('returns the stored values', async () => {
      prisma.notificationPreference.findUnique.mockResolvedValue({
        newMatch: false,
        newMessage: true,
      });

      await expect(service.getPreferences('u1')).resolves.toEqual({
        newMatch: false,
        newMessage: true,
      });
    });

    it('defaults to everything on when no row exists', async () => {
      prisma.notificationPreference.findUnique.mockResolvedValue(null);

      await expect(service.getPreferences('u1')).resolves.toEqual({
        newMatch: true,
        newMessage: true,
      });
    });
  });

  describe('updatePreferences', () => {
    it('changes only the supplied field and defaults the other on create', async () => {
      prisma.notificationPreference.upsert.mockResolvedValue({ newMatch: true, newMessage: false });

      const result = await service.updatePreferences('u1', { newMessage: false });

      expect(result).toEqual({ newMatch: true, newMessage: false });
      expect(prisma.notificationPreference.upsert).toHaveBeenCalledWith({
        where: { userId: 'u1' },
        update: { newMessage: false },
        create: { userId: 'u1', newMatch: true, newMessage: false },
        select: { newMatch: true, newMessage: true },
      });
    });

    it('can change both fields', async () => {
      prisma.notificationPreference.upsert.mockResolvedValue({
        newMatch: false,
        newMessage: false,
      });

      await service.updatePreferences('u1', { newMatch: false, newMessage: false });

      expect(prisma.notificationPreference.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ update: { newMatch: false, newMessage: false } })
      );
    });
  });
});
