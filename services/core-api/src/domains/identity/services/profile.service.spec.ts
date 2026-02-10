/**
 * Profile Service - Unit Tests (TDD)
 *
 * Test-First Approach following BeSync testing standards
 *
 * @module Identity/Profile
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { ProfileService } from './profile.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorageService } from '../../../common/storage/storage.service';

// Mock profile data - cast to any to bypass Prisma strict types in tests
const mockProfile: any = {
  id: 'profile-123',
  userId: 'user-123',
  displayName: 'John Doe',
  dateOfBirth: new Date('1995-05-15'),
  gender: 'male',
  bio: 'Looking for genuine connections',
  latitude: 52.3676,
  longitude: 4.9041,
  datingMode: 'OPEN_TO_EITHER',
  voiceNoteUrl: null,
  livePhotoUrl: null,
  sensoryPrimary: false,
  attractionScoreBeauty: 0,
  attractionScoreCareer: 0,
  attractionScoreOverall: 0,
  karmaScore: 5.0,
  gentlemanBadge: false,
  ladyBadge: false,
  badges: null,
  ghostingFlag: false,
  ghostingUntil: null,
  ghostingCount: 0,
  routinePatterns: null,
  routineHash: null,
  spotifyConnected: false,
  musicDnaHash: null,
  voiceSignature: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  photos: [],
};

// Valid create profile DTO - cast to any for service call
const createProfileDto: any = {
  displayName: 'John Doe',
  dateOfBirth: '1995-05-15',
  gender: 'male',
  bio: 'Looking for genuine connections',
  latitude: 52.3676,
  longitude: 4.9041,
  datingMode: 'OPEN_TO_EITHER',
};

describe('ProfileService', () => {
  let service: ProfileService;
  let prisma: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProfileService,
        {
          provide: PrismaService,
          useValue: {
            profile: {
              findUnique: jest.fn(),
              create: jest.fn(),
              update: jest.fn(),
            },
            profilePrompt: {
              findFirst: jest.fn(),
              update: jest.fn(),
            },
          },
        },
        {
          provide: StorageService,
          useValue: {
            generateVoiceKey: jest.fn().mockReturnValue('voice/user-123/prompt-123.m4a'),
            getPresignedUploadUrl: jest.fn().mockResolvedValue({ url: 'https://upload.url', expiresIn: 300 }),
            getPublicUrl: jest.fn().mockReturnValue('https://cdn.besync.app/voice/user-123/prompt-123.m4a'),
            deleteObject: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    service = module.get<ProfileService>(ProfileService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  // ============================================
  // CREATE PROFILE TESTS
  // ============================================
  describe('create', () => {
    it('should_create_profile_when_data_valid', async () => {
      // Arrange
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.profile, 'create').mockResolvedValue(mockProfile);

      // Act
      const result = await service.create('user-123', createProfileDto);

      // Assert
      expect(result).toHaveProperty('displayName', 'John Doe');
      expect(result).toHaveProperty('age');
      expect(result).not.toHaveProperty('dateOfBirth'); // Should be replaced with age
    });

    it('should_throw_conflict_when_profile_already_exists', async () => {
      // Arrange
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(mockProfile);

      // Act & Assert
      await expect(service.create('user-123', createProfileDto)).rejects.toThrow(
        ConflictException,
      );
    });

    it('should_calculate_age_correctly', async () => {
      // Arrange
      const youngProfile = {
        ...mockProfile,
        dateOfBirth: new Date('2000-01-01'), // ~26 years old in 2026
      };
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(null);
      jest.spyOn(prisma.profile, 'create').mockResolvedValue(youngProfile);

      // Act
      const result = await service.create('user-123', {
        ...createProfileDto,
        dateOfBirth: '2000-01-01',
      });

      // Assert
      expect(result.age).toBe(26); // In 2026
    });

    it('should_convert_dateOfBirth_string_to_date', async () => {
      // Arrange
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(null);
      const createSpy = jest.spyOn(prisma.profile, 'create').mockResolvedValue(mockProfile);

      // Act
      await service.create('user-123', createProfileDto);

      // Assert
      const createCall = createSpy.mock.calls[0]![0] as { data: { dateOfBirth: Date } };
      expect(createCall.data.dateOfBirth).toBeInstanceOf(Date);
    });
  });

  // ============================================
  // FIND BY USER ID TESTS
  // ============================================
  describe('findByUserId', () => {
    it('should_return_profile_with_photos', async () => {
      // Arrange
      const profileWithPhotos = {
        ...mockProfile,
        photos: [
          { id: 'photo-1', url: 'https://example.com/photo1.jpg', isPrimary: true },
        ],
      };
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(profileWithPhotos);

      // Act
      const result = await service.findByUserId('user-123');

      // Assert
      expect(result).toHaveProperty('photos');
      expect(result.photos).toHaveLength(1);
    });

    it('should_throw_not_found_when_profile_missing', async () => {
      // Arrange
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(null);

      // Act & Assert
      await expect(service.findByUserId('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should_return_age_instead_of_dateOfBirth', async () => {
      // Arrange
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(mockProfile);

      // Act
      const result = await service.findByUserId('user-123');

      // Assert
      expect(result).toHaveProperty('age');
      expect(result).not.toHaveProperty('dateOfBirth');
    });
  });

  // ============================================
  // UPDATE PROFILE TESTS
  // ============================================
  describe('update', () => {
    it('should_update_profile_fields', async () => {
      // Arrange
      const updatedProfile = {
        ...mockProfile,
        bio: 'Updated bio',
      };
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(mockProfile);
      jest.spyOn(prisma.profile, 'update').mockResolvedValue(updatedProfile);

      // Act
      const result = await service.update('user-123', { bio: 'Updated bio' });

      // Assert
      expect(result.bio).toBe('Updated bio');
    });

    it('should_throw_not_found_when_profile_missing', async () => {
      // Arrange
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(null);

      // Act & Assert
      await expect(
        service.update('non-existent', { bio: 'Updated bio' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should_only_update_provided_fields', async () => {
      // Arrange
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(mockProfile);
      const updateSpy = jest.spyOn(prisma.profile, 'update').mockResolvedValue(mockProfile);

      // Act
      await service.update('user-123', { bio: 'New bio' });

      // Assert
      const updateCall = updateSpy.mock.calls[0]![0] as { data: Record<string, unknown> };
      expect(updateCall.data).toEqual({ bio: 'New bio' });
      expect(updateCall.data).not.toHaveProperty('displayName');
    });
  });

  // ============================================
  // FIND BY ID TESTS
  // ============================================
  describe('findById', () => {
    it('should_return_public_profile', async () => {
      // Arrange
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(mockProfile);

      // Act
      const result = await service.findById('profile-123');

      // Assert
      expect(result).toHaveProperty('displayName');
      expect(result).toHaveProperty('age');
    });

    it('should_throw_not_found_when_profile_missing', async () => {
      // Arrange
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(null);

      // Act & Assert
      await expect(service.findById('non-existent')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ============================================
  // HAS PROFILE TESTS
  // ============================================
  describe('hasProfile', () => {
    it('should_return_true_when_profile_exists', async () => {
      // Arrange
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue({ id: 'profile-123' } as any);

      // Act
      const result = await service.hasProfile('user-123');

      // Assert
      expect(result).toBe(true);
    });

    it('should_return_false_when_profile_missing', async () => {
      // Arrange
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(null);

      // Act
      const result = await service.hasProfile('non-existent');

      // Assert
      expect(result).toBe(false);
    });
  });
});
