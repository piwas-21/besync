/**
 * Photo Service Unit Tests
 *
 * Tests photo upload orchestration with mocked dependencies.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PhotoService } from './photo.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorageService } from '../../../common/storage';

describe('PhotoService', () => {
  let service: PhotoService;
  let prisma: any;
  let storage: any;

  const mockUserId = 'user-123';
  const mockProfileId = 'profile-456';
  const mockProfile = {
    id: mockProfileId,
    userId: mockUserId,
    photos: [],
  };

  beforeEach(async () => {
    const mockPrisma = {
      user: {
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      profile: {
        findUnique: jest.fn(),
      },
      photo: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };

    const mockStorage = {
      generatePhotoKey: jest.fn().mockReturnValue('photos/user-123/photo-1.jpg'),
      getPresignedUploadUrl: jest.fn().mockResolvedValue({
        url: 'https://presigned-url.com',
        key: 'photos/user-123/photo-1.jpg',
        expiresIn: 300,
      }),
      getPublicUrl: jest.fn().mockReturnValue('https://cdn.test.com/photos/user-123/photo-1.jpg'),
      objectExists: jest.fn().mockResolvedValue(true),
      deleteObject: jest.fn().mockResolvedValue(undefined),
      deleteByPrefix: jest.fn().mockResolvedValue(3),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PhotoService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: StorageService, useValue: mockStorage },
      ],
    }).compile();

    service = module.get<PhotoService>(PhotoService);
    prisma = module.get(PrismaService);
    storage = module.get(StorageService);
  });

  describe('requestUpload', () => {
    it('should generate a presigned upload URL', async () => {
      prisma.profile.findUnique.mockResolvedValue(mockProfile);

      const result = await service.requestUpload(mockUserId, {
        contentType: 'image/jpeg',
      });

      expect(result).toHaveProperty('url');
      expect(result).toHaveProperty('photoId');
      expect(result).toHaveProperty('key');
      expect(result).toHaveProperty('expiresIn');
    });

    it('should reject unsupported content types', async () => {
      await expect(
        service.requestUpload(mockUserId, {
          contentType: 'application/pdf',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject when profile not found', async () => {
      prisma.profile.findUnique.mockResolvedValue(null);

      await expect(
        service.requestUpload(mockUserId, {
          contentType: 'image/jpeg',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should reject when max photos reached', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: Array(6).fill({ id: 'photo' }),
      });

      await expect(
        service.requestUpload(mockUserId, {
          contentType: 'image/jpeg',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should accept all valid content types', async () => {
      prisma.profile.findUnique.mockResolvedValue(mockProfile);

      const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
      for (const contentType of validTypes) {
        const result = await service.requestUpload(mockUserId, { contentType });
        expect(result).toHaveProperty('url');
      }
    });
  });

  describe('confirmUpload', () => {
    it('should create a photo record after upload confirmation', async () => {
      prisma.profile.findUnique.mockResolvedValue(mockProfile);
      const mockPhoto = {
        id: 'photo-1',
        profileId: mockProfileId,
        url: 'https://cdn.test.com/photos/user-123/photo-1.jpg',
        isPrimary: true,
        isLive: false,
        order: 0,
        createdAt: new Date(),
      };
      prisma.photo.create.mockResolvedValue(mockPhoto);

      const result = await service.confirmUpload(mockUserId, 'photo-1');

      expect(result).toHaveProperty('id', 'photo-1');
      expect(result).toHaveProperty('isPrimary', true); // First photo is primary
      expect(prisma.photo.create).toHaveBeenCalled();
    });

    it('should set first photo as primary by default', async () => {
      prisma.profile.findUnique.mockResolvedValue(mockProfile);
      prisma.photo.create.mockResolvedValue({
        id: 'photo-1',
        isPrimary: true,
        isLive: false,
        order: 0,
        url: 'https://cdn.test.com/photos/user-123/photo-1.jpg',
        createdAt: new Date(),
      });

      const result = await service.confirmUpload(mockUserId, 'photo-1');
      expect(result.isPrimary).toBe(true);
    });

    it('should throw if photo not found in storage', async () => {
      prisma.profile.findUnique.mockResolvedValue(mockProfile);
      storage.objectExists.mockResolvedValue(false);

      await expect(
        service.confirmUpload(mockUserId, 'nonexistent'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getUserPhotos', () => {
    it('should return ordered photos for a user', async () => {
      const photos = [
        { id: 'p1', url: 'url1', isPrimary: true, isLive: false, order: 0, createdAt: new Date() },
        { id: 'p2', url: 'url2', isPrimary: false, isLive: false, order: 1, createdAt: new Date() },
      ];
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos,
      });

      const result = await service.getUserPhotos(mockUserId);
      expect(result).toHaveLength(2);
      expect(result[0]!.isPrimary).toBe(true);
    });

    it('should throw if profile not found', async () => {
      prisma.profile.findUnique.mockResolvedValue(null);
      await expect(service.getUserPhotos(mockUserId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('deletePhoto', () => {
    it('should delete from R2 and database', async () => {
      prisma.profile.findUnique.mockResolvedValue({ id: mockProfileId, userId: mockUserId });
      prisma.photo.findFirst.mockResolvedValue({
        id: 'photo-1',
        profileId: mockProfileId,
        url: 'https://cdn.test.com/photos/user-123/photo-1.jpg',
        isPrimary: false,
      });
      prisma.photo.findMany.mockResolvedValue([]);

      await service.deletePhoto(mockUserId, 'photo-1');

      expect(storage.deleteObject).toHaveBeenCalled();
      expect(prisma.photo.delete).toHaveBeenCalledWith({ where: { id: 'photo-1' } });
    });

    it('should promote next photo when primary is deleted', async () => {
      prisma.profile.findUnique.mockResolvedValue({ id: mockProfileId, userId: mockUserId });
      prisma.photo.findFirst
        .mockResolvedValueOnce({
          id: 'photo-1',
          profileId: mockProfileId,
          url: 'https://cdn.test.com/photos/user-123/photo-1.jpg',
          isPrimary: true,
        })
        .mockResolvedValueOnce({ id: 'photo-2' }); // Next photo to promote
      prisma.photo.findMany.mockResolvedValue([]);

      await service.deletePhoto(mockUserId, 'photo-1');

      expect(prisma.photo.update).toHaveBeenCalledWith({
        where: { id: 'photo-2' },
        data: { isPrimary: true },
      });
    });

    it('should throw if photo not found', async () => {
      prisma.profile.findUnique.mockResolvedValue({ id: mockProfileId, userId: mockUserId });
      prisma.photo.findFirst.mockResolvedValue(null);

      await expect(service.deletePhoto(mockUserId, 'nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('setPrimary', () => {
    it('should set a photo as primary', async () => {
      prisma.profile.findUnique.mockResolvedValue({ id: mockProfileId, userId: mockUserId });
      prisma.photo.findFirst.mockResolvedValue({
        id: 'photo-2',
        profileId: mockProfileId,
      });
      prisma.photo.update.mockResolvedValue({
        id: 'photo-2',
        url: 'url2',
        isPrimary: true,
        isLive: false,
        order: 1,
        createdAt: new Date(),
      });

      const result = await service.setPrimary(mockUserId, 'photo-2');

      expect(result.isPrimary).toBe(true);
      expect(prisma.photo.updateMany).toHaveBeenCalledWith({
        where: { profileId: mockProfileId, isPrimary: true },
        data: { isPrimary: false },
      });
    });
  });

  describe('reorderPhotos', () => {
    it('should reorder photos by ID array', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: [
          { id: 'p1', url: 'url1', isPrimary: true, isLive: false, order: 0, createdAt: new Date() },
          { id: 'p2', url: 'url2', isPrimary: false, isLive: false, order: 1, createdAt: new Date() },
        ],
      });

      // Mock the getUserPhotos call inside reorderPhotos
      prisma.photo.update.mockResolvedValue({});

      await service.reorderPhotos(mockUserId, ['p2', 'p1']);

      expect(prisma.photo.update).toHaveBeenCalledTimes(2);
    });

    it('should reject IDs not belonging to the profile', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: [{ id: 'p1' }],
      });

      await expect(
        service.reorderPhotos(mockUserId, ['p1', 'foreign-id']),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('deleteAllUserPhotos', () => {
    it('should delete all photos from R2 and database', async () => {
      prisma.profile.findUnique.mockResolvedValue(mockProfile);

      const count = await service.deleteAllUserPhotos(mockUserId);

      expect(storage.deleteByPrefix).toHaveBeenCalledWith(`photos/${mockUserId}/`);
      expect(prisma.photo.deleteMany).toHaveBeenCalled();
      expect(count).toBe(3);
    });
  });

  // A selfie verification belongs to the primary photo it was compared with
  describe('selfie verification is cleared when the primary photo changes', () => {
    const CLEARED = {
      where: { id: mockUserId, photoVerified: true },
      data: { photoVerified: false },
    };
    const photo = (id: string, extra: Record<string, unknown> = {}) => ({
      id,
      profileId: mockProfileId,
      url: `https://cdn.test.com/photos/user-123/${id}.jpg`,
      isPrimary: false,
      isLive: false,
      order: 0,
      createdAt: new Date(),
      ...extra,
    });

    beforeEach(() => {
      prisma.profile.findUnique.mockResolvedValue({ id: mockProfileId, userId: mockUserId });
      prisma.photo.findMany.mockResolvedValue([]);
      prisma.photo.update.mockResolvedValue(photo('photo-2', { isPrimary: true }));
    });

    it('setPrimary to a different photo clears photoVerified, before the swap', async () => {
      prisma.photo.findFirst.mockResolvedValue(photo('photo-2'));

      await service.setPrimary(mockUserId, 'photo-2');

      expect(prisma.user.updateMany).toHaveBeenCalledWith(CLEARED);
      expect(prisma.user.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
        prisma.photo.updateMany.mock.invocationCallOrder[0],
      );
    });

    it('clears only photoVerified: soulIdVerified (the separate ZKP Soul ID) is never touched', async () => {
      prisma.photo.findFirst.mockResolvedValue(photo('photo-2'));

      await service.setPrimary(mockUserId, 'photo-2');

      const data = prisma.user.updateMany.mock.calls[0][0].data;
      expect(Object.keys(data)).toEqual(['photoVerified']);
    });

    it('setPrimary on the photo that is already primary keeps the verification', async () => {
      prisma.photo.findFirst.mockResolvedValue(photo('photo-1', { isPrimary: true }));
      prisma.photo.update.mockResolvedValue(photo('photo-1', { isPrimary: true }));

      await service.setPrimary(mockUserId, 'photo-1');

      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('deleting the primary photo clears photoVerified, before anything is deleted', async () => {
      prisma.photo.findFirst
        .mockResolvedValueOnce(photo('photo-1', { isPrimary: true }))
        .mockResolvedValueOnce(null);

      await service.deletePhoto(mockUserId, 'photo-1');

      expect(prisma.user.updateMany).toHaveBeenCalledWith(CLEARED);
      expect(prisma.user.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
        storage.deleteObject.mock.invocationCallOrder[0],
      );
    });

    it('deleting a non-primary photo keeps the verification', async () => {
      prisma.photo.findFirst.mockResolvedValue(photo('photo-3'));

      await service.deletePhoto(mockUserId, 'photo-3');

      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('a new upload that replaces the primary clears photoVerified', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: [photo('photo-1', { isPrimary: true })],
      });
      prisma.photo.create.mockResolvedValue(photo('photo-2', { isPrimary: true }));

      await service.confirmUpload(mockUserId, 'photo-2', { isPrimary: true });

      expect(prisma.user.updateMany).toHaveBeenCalledWith(CLEARED);
    });

    it('a new non-primary upload, or the very first photo, keeps the verification', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: [photo('photo-1', { isPrimary: true })],
      });
      prisma.photo.create.mockResolvedValue(photo('photo-2'));
      await service.confirmUpload(mockUserId, 'photo-2', { isPrimary: false });

      prisma.profile.findUnique.mockResolvedValue({ ...mockProfile, photos: [] });
      prisma.photo.create.mockResolvedValue(photo('photo-1', { isPrimary: true }));
      await service.confirmUpload(mockUserId, 'photo-1');

      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('reordering keeps the verification while a photo is flagged primary', async () => {
      prisma.profile.findUnique.mockResolvedValue({
        ...mockProfile,
        photos: [photo('p1', { isPrimary: true, order: 0 }), photo('p2', { order: 1 })],
      });
      prisma.photo.update.mockResolvedValue({});

      await service.reorderPhotos(mockUserId, ['p2', 'p1']);

      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('without a flagged primary, a reorder that changes the lead photo clears photoVerified', async () => {
      const photos = [photo('p1', { order: 0 }), photo('p2', { order: 1 })];
      // before: p1 leads; after the update the profile lists p2 first
      prisma.profile.findUnique
        .mockResolvedValueOnce({ ...mockProfile, photos })
        .mockResolvedValueOnce({ ...mockProfile, photos: [photos[1], photos[0]] });
      prisma.photo.update.mockResolvedValue({});

      await service.reorderPhotos(mockUserId, ['p2', 'p1']);

      expect(prisma.user.updateMany).toHaveBeenCalledWith(CLEARED);
    });

    it('without a flagged primary, a reorder that keeps the lead photo keeps the verification', async () => {
      const photos = [photo('p1', { order: 0 }), photo('p2', { order: 1 })];
      prisma.profile.findUnique.mockResolvedValue({ ...mockProfile, photos });
      prisma.photo.update.mockResolvedValue({});

      await service.reorderPhotos(mockUserId, ['p1', 'p2']);

      expect(prisma.user.updateMany).not.toHaveBeenCalled();
    });

    it('GDPR erasure of all photos clears photoVerified', async () => {
      prisma.profile.findUnique.mockResolvedValue(mockProfile);

      await service.deleteAllUserPhotos(mockUserId);

      expect(prisma.user.updateMany).toHaveBeenCalledWith(CLEARED);
    });

    it('does not fail the photo change when there was nothing to clear', async () => {
      prisma.user.updateMany.mockResolvedValue({ count: 0 });
      prisma.photo.findFirst.mockResolvedValue(photo('photo-2'));

      await expect(service.setPrimary(mockUserId, 'photo-2')).resolves.toMatchObject({
        id: 'photo-2',
      });
    });
  });
});
