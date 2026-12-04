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
import type { CompletenessItem } from './profile-completeness';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { StorageService } from '../../../common/storage/storage.service';
import { SlidingWindowService } from '../../../common/redis/sliding-window.service';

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
        { provide: SlidingWindowService, useValue: { tryConsume: jest.fn(), refund: jest.fn() } },
        {
          provide: PrismaService,
          useValue: {
            profile: {
              findUnique: jest.fn(),
              findFirst: jest.fn(),
              findMany: jest.fn().mockResolvedValue([]),
              create: jest.fn(),
              update: jest.fn(),
            },
            block: {
              findFirst: jest.fn(),
            },
            match: {
              findFirst: jest.fn(),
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
            getPresignedUploadUrl: jest
              .fn()
              .mockResolvedValue({ url: 'https://upload.url', expiresIn: 300 }),
            getPublicUrl: jest
              .fn()
              .mockReturnValue('https://cdn.besync.app/voice/user-123/prompt-123.m4a'),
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
      await expect(service.create('user-123', createProfileDto)).rejects.toThrow(ConflictException);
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
        photos: [{ id: 'photo-1', url: 'https://example.com/photo1.jpg', isPrimary: true }],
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
      await expect(service.findByUserId('non-existent')).rejects.toThrow(NotFoundException);
    });

    it('should_keep_the_full_profile_for_the_owner', async () => {
      // The owner's own GET /profiles/me is unchanged: coordinates etc. stay visible
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue({
        ...mockProfile,
        routinePatterns: 'enc',
        voiceSignature: 'sig',
      });

      const result = await service.findByUserId('user-123');

      expect(result).toMatchObject({
        userId: 'user-123',
        latitude: 52.3676,
        longitude: 4.9041,
        routinePatterns: 'enc',
        voiceSignature: 'sig',
        ghostingFlag: false,
      });
    });

    it('should_include_completeness_for_the_owner', async () => {
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue({
        ...mockProfile,
        photos: [{}, {}, {}],
        prompts: [{ answer: 'a' }, { answer: '', voiceUrl: 'https://v/1.m4a' }],
        bio: 'Hi',
      });

      const result = await service.findByUserId('user-123');

      expect(result.completeness.items).toHaveLength(11);
      expect(result.completeness.score).toBe(45);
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

    it('should_include_completeness_in_the_update_response', async () => {
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(mockProfile);
      jest
        .spyOn(prisma.profile, 'update')
        .mockResolvedValue({ ...mockProfile, kidsWants: 'WANTS' });

      const result = await service.update('user-123', { bio: 'x' });

      expect(result.completeness.score).toBe(20);
      const items: CompletenessItem[] = result.completeness.items;
      expect(items.find((i) => i.key === 'familyPlans')?.done).toBe(true);
    });

    it('should_throw_not_found_when_profile_missing', async () => {
      // Arrange
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(null);

      // Act & Assert
      await expect(service.update('non-existent', { bio: 'Updated bio' })).rejects.toThrow(
        NotFoundException
      );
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

    it('stores hiddenFields as sent and drops the religion visible flag when religion is hidden (T-219)', async () => {
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(mockProfile);
      const updateSpy = jest.spyOn(prisma.profile, 'update').mockResolvedValue(mockProfile);

      await service.update('user-123', { hiddenFields: ['heightCm', 'religion'] });

      const data = (updateSpy.mock.calls[0]![0] as { data: Record<string, unknown> }).data;
      expect(data).toEqual({ hiddenFields: ['heightCm', 'religion'], religionVisible: false });
    });

    it('stores hiddenFields: null as an empty list (T-219)', async () => {
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(mockProfile);
      const updateSpy = jest.spyOn(prisma.profile, 'update').mockResolvedValue(mockProfile);

      await service.update('user-123', { hiddenFields: null } as never);

      const data = (updateSpy.mock.calls[0]![0] as { data: Record<string, unknown> }).data;
      expect(data).toEqual({ hiddenFields: [] });
    });

    it('leaves the sensitive visible flags alone when only other fields are hidden (T-219)', async () => {
      jest.spyOn(prisma.profile, 'findUnique').mockResolvedValue(mockProfile);
      const updateSpy = jest.spyOn(prisma.profile, 'update').mockResolvedValue(mockProfile);

      await service.update('user-123', { hiddenFields: [] });

      const data = (updateSpy.mock.calls[0]![0] as { data: Record<string, unknown> }).data;
      expect(data).toEqual({ hiddenFields: [] });
    });
  });

  // ============================================
  // FIND PUBLIC BY ID TESTS (GET /profiles/:id)
  // ============================================
  describe('findPublicById', () => {
    const VIEWER = 'viewer-1';
    const OWNER = 'user-123';

    // What the allow-list select returns for another user's profile
    const publicRow: any = {
      id: 'profile-123',
      userId: OWNER,
      displayName: 'John Doe',
      dateOfBirth: new Date('1995-05-15'),
      gender: 'male',
      bio: 'Looking for genuine connections',
      datingMode: 'OPEN_TO_EITHER',
      karmaScore: '5.5',
      gentlemanBadge: true,
      ladyBadge: false,
      badges: ['early-adopter', 42],
      photos: [
        {
          id: 'photo-1',
          url: 'https://cdn/1.jpg',
          isPrimary: true,
          order: 0,
          createdAt: new Date('2026-01-01'),
        },
        {
          id: 'photo-2',
          url: 'https://cdn/2.jpg',
          isPrimary: false,
          order: 1,
          createdAt: new Date('2026-01-02'),
        },
      ],
      prompts: [
        {
          id: 'pp-1',
          answer: 'Hiking',
          order: 0,
          voiceUrl: null,
          voiceDuration: null,
          prompt: { id: 'p-1', text: 'Best weekend?', category: 'LIGHT_FUN' },
        },
      ],
      user: {
        accountStatus: 'ACTIVE',
        deletedAt: null,
        photoVerified: true,
        photoVerifiedPhotoId: 'photo-1',
        soulIdVerified: false,
      },
    };

    beforeEach(() => {
      jest.spyOn(prisma.block, 'findFirst').mockResolvedValue(null);
    });

    describe('paused profile (T-075)', () => {
      const pausedRow = () => ({
        ...publicRow,
        user: { ...publicRow.user, profilePausedAt: new Date() },
      });

      it('is a 404 for a viewer without a match', async () => {
        jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue(pausedRow());
        const matchSpy = jest.spyOn(prisma.match, 'findFirst').mockResolvedValue(null);

        await expect(service.findPublicById(VIEWER, 'profile-123')).rejects.toThrow(
          new NotFoundException('Profile not found')
        );
        expect(matchSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { user1Id: OWNER, user2Id: VIEWER, status: { in: ['ACTIVE', 'UNMATCHED'] } },
          })
        );
      });

      it('looks the match up with lowercased ids in code-unit order, not locale order', async () => {
        jest
          .spyOn(prisma.profile, 'findFirst')
          .mockResolvedValue({ ...pausedRow(), userId: 'user-f' } as never);
        const matchSpy = jest.spyOn(prisma.match, 'findFirst').mockResolvedValue(null);

        // localeCompare would put 'user-é' first; the stored pair follows the default sort.
        await expect(service.findPublicById('USER-É', 'profile-123')).rejects.toThrow(
          NotFoundException
        );
        expect(matchSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            where: {
              user1Id: 'user-f',
              user2Id: 'user-é',
              status: { in: ['ACTIVE', 'UNMATCHED'] },
            },
          })
        );
      });

      it('stays visible to a matched viewer', async () => {
        jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue(pausedRow());
        jest.spyOn(prisma.match, 'findFirst').mockResolvedValue({ id: 'm-1' } as never);

        await expect(service.findPublicById(VIEWER, 'profile-123')).resolves.toMatchObject({
          id: OWNER,
        });
      });

      it('stays visible to a closed-kindly (UNMATCHED) chat partner', async () => {
        jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue(pausedRow());
        const matchSpy = jest
          .spyOn(prisma.match, 'findFirst')
          .mockResolvedValue({ id: 'm-2' } as never);

        await expect(service.findPublicById(VIEWER, 'profile-123')).resolves.toMatchObject({
          id: OWNER,
        });
        expect(matchSpy.mock.calls[0]![0]).toMatchObject({
          where: { status: { in: ['ACTIVE', 'UNMATCHED'] } }, // BLOCKED matches never count
        });
      });

      it('is a 404 for a blocked pair even with a closed match (block check runs first)', async () => {
        jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue(pausedRow());
        jest.spyOn(prisma.block, 'findFirst').mockResolvedValue({ id: 'b-1' } as never);
        const matchSpy = jest
          .spyOn(prisma.match, 'findFirst')
          .mockResolvedValue({ id: 'm-2' } as never);

        await expect(service.findPublicById(VIEWER, 'profile-123')).rejects.toThrow(
          NotFoundException
        );
        expect(matchSpy).not.toHaveBeenCalled();
      });

      it('stays visible to the owner without a match lookup', async () => {
        jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue(pausedRow());
        const matchSpy = jest.spyOn(prisma.match, 'findFirst');

        await expect(service.findPublicById(OWNER, 'profile-123')).resolves.toBeDefined();
        expect(matchSpy).not.toHaveBeenCalled();
      });
    });

    it('should_return_the_public_profile_shape', async () => {
      jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue(publicRow);

      const result = await service.findPublicById(VIEWER, 'profile-123');

      expect(result).toEqual({
        id: OWNER, // user id, like discovery
        displayName: 'John Doe',
        age: expect.any(Number),
        gender: 'male',
        bio: 'Looking for genuine connections',
        datingMode: 'OPEN_TO_EITHER',
        photos: [
          { id: 'photo-1', url: 'https://cdn/1.jpg', isPrimary: true, order: 0 },
          { id: 'photo-2', url: 'https://cdn/2.jpg', isPrimary: false, order: 1 },
        ],
        prompts: [
          {
            id: 'pp-1',
            answer: 'Hiking',
            order: 0,
            voiceUrl: null,
            voiceDuration: null,
            prompt: { id: 'p-1', text: 'Best weekend?', category: 'LIGHT_FUN' },
          },
        ],
        karmaScore: 5.5,
        badges: ['gentleman', 'verified', 'early-adopter'],
        details: {}, // T-114: no details set, no distance (positions unknown)
      });
    });

    it('should_never_expose_coordinates_or_private_fields', async () => {
      // Even if a column slipped into the query result it must not be copied out
      jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue({
        ...publicRow,
        latitude: 52.3676,
        longitude: 4.9041,
        routinePatterns: 'enc',
        routineHash: 'hash',
        voiceSignature: 'sig',
        ghostingFlag: true,
        ghostingUntil: new Date(),
        ghostingCount: 3,
        musicDnaHash: 'dna',
        voiceNoteUrl: 'https://cdn/v.m4a',
        livePhotoUrl: 'https://cdn/l.jpg',
      });

      const result = await service.findPublicById(VIEWER, 'profile-123');
      const json = JSON.stringify(result);

      for (const key of [
        'latitude',
        'longitude',
        'routinePatterns',
        'routineHash',
        'voiceSignature',
        'ghosting',
        'musicDnaHash',
        'voiceNoteUrl',
        'livePhotoUrl',
        'dateOfBirth',
        'userId',
        'profileId',
        'accountStatus',
      ]) {
        expect(json).not.toContain(key);
      }
      expect(json).not.toContain('52.3676');
    });

    it('should_only_select_allow_listed_columns', async () => {
      const findFirst = jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue(publicRow);

      await service.findPublicById(VIEWER, 'profile-123');

      const args = findFirst.mock.calls[0]![0] as {
        select: Record<string, unknown>;
        include?: unknown;
      };
      expect(args.include).toBeUndefined();
      for (const key of [
        'latitude',
        'longitude',
        'routinePatterns',
        'routineHash',
        'voiceSignature',
        'ghostingFlag',
      ]) {
        expect(args.select).not.toHaveProperty(key);
      }
      // T-114: the details are selected explicitly, incl. the flags that gate religion/politics
      expect(args.select).toMatchObject({
        heightCm: true,
        interests: true,
        religion: true,
        religionVisible: true,
        politics: true,
        politicsVisible: true,
      });
    });

    it('should_accept_a_user_id_as_well_as_a_profile_id', async () => {
      const findFirst = jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue(publicRow);

      await service.findPublicById(VIEWER, 'some-id');

      expect(findFirst.mock.calls[0]![0]!.where).toEqual({
        OR: [{ id: 'some-id' }, { userId: 'some-id' }],
      });
    });

    it('should_omit_the_verified_badge_when_the_verified_photo_is_no_longer_the_lead', async () => {
      jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue({
        ...publicRow,
        user: { ...publicRow.user, photoVerifiedPhotoId: 'photo-2' }, // not the primary
      });

      const result = await service.findPublicById(VIEWER, 'profile-123');

      expect(result.badges).not.toContain('verified');
    });

    it('should_give_the_verified_badge_to_soul_id_users', async () => {
      jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue({
        ...publicRow,
        user: { ...publicRow.user, photoVerified: false, soulIdVerified: true },
      });

      const result = await service.findPublicById(VIEWER, 'profile-123');

      expect(result.badges).toContain('verified');
    });

    it('should_throw_not_found_when_profile_missing', async () => {
      jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue(null);

      await expect(service.findPublicById(VIEWER, 'non-existent')).rejects.toThrow(
        NotFoundException
      );
    });

    it.each(['SUSPENDED', 'BANNED', 'DEACTIVATED', 'PENDING'])(
      'should_throw_not_found_when_account_is_%s',
      async (accountStatus) => {
        jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue({
          ...publicRow,
          user: { ...publicRow.user, accountStatus },
        });

        await expect(service.findPublicById(VIEWER, 'profile-123')).rejects.toThrow(
          NotFoundException
        );
      }
    );

    it('should_throw_not_found_when_account_is_deleted', async () => {
      jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue({
        ...publicRow,
        user: { ...publicRow.user, deletedAt: new Date() },
      });

      await expect(service.findPublicById(VIEWER, 'profile-123')).rejects.toThrow(
        NotFoundException
      );
    });

    it('should_throw_the_same_not_found_when_either_side_blocked_the_other', async () => {
      jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue(publicRow);
      const blockFind = jest
        .spyOn(prisma.block, 'findFirst')
        .mockResolvedValue({ id: 'block-1' } as any);

      await expect(service.findPublicById(VIEWER, 'profile-123')).rejects.toThrow(
        new NotFoundException('Profile not found')
      );
      expect(blockFind).toHaveBeenCalledWith({
        where: {
          OR: [
            { blockerUserId: VIEWER, blockedUserId: OWNER },
            { blockerUserId: OWNER, blockedUserId: VIEWER },
          ],
        },
        select: { id: true },
      });
    });

    it('should_allow_viewing_your_own_profile_without_a_block_lookup', async () => {
      jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue(publicRow);
      const blockFind = jest.spyOn(prisma.block, 'findFirst');

      const result = await service.findPublicById(OWNER, 'profile-123');

      expect(result.id).toBe(OWNER);
      expect(blockFind).not.toHaveBeenCalled();
    });
  });

  // ============================================
  // RESOLVE VISIBLE PROFILE (used by prompts)
  // ============================================
  describe('resolveVisibleProfile', () => {
    const row: any = {
      id: 'profile-123',
      userId: 'user-123',
      user: { accountStatus: 'ACTIVE', deletedAt: null },
    };

    beforeEach(() => {
      jest.spyOn(prisma.block, 'findFirst').mockResolvedValue(null);
    });

    it('should_return_profile_and_user_ids_when_visible', async () => {
      jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue(row);

      await expect(service.resolveVisibleProfile('viewer-1', 'profile-123')).resolves.toEqual({
        id: 'profile-123',
        userId: 'user-123',
      });
    });

    it.each([
      ['missing', null],
      ['suspended', { ...row, user: { accountStatus: 'SUSPENDED', deletedAt: null } }],
      ['deleted', { ...row, user: { accountStatus: 'ACTIVE', deletedAt: new Date() } }],
    ])('should_throw_not_found_when_%s', async (_label, value) => {
      jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue(value as any);

      await expect(service.resolveVisibleProfile('viewer-1', 'profile-123')).rejects.toThrow(
        NotFoundException
      );
    });

    it('should_throw_not_found_when_blocked', async () => {
      jest.spyOn(prisma.profile, 'findFirst').mockResolvedValue(row);
      jest.spyOn(prisma.block, 'findFirst').mockResolvedValue({ id: 'b' } as any);

      await expect(service.resolveVisibleProfile('viewer-1', 'profile-123')).rejects.toThrow(
        NotFoundException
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
