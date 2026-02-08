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
});
