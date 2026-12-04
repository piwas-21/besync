/**
 * Discovery Service - Unit Tests
 *
 * R4: Tests for discovery feed, like, pass, and anti-dopamine limits.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { VIEWER_FILTER_SELECT } from './discovery-scan';
import { DiscoveryService } from './discovery.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { PassUndoService } from './pass-undo.service';
import { VaultMigrationService } from './vault-migration.service';
import { NotificationsService } from '../../notifications/services/notifications.service';

import { asPromise } from '../../../common/async/as-promise';
const mockPrisma: any = {
  profile: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
  },
  photo: { findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
  profilePrompt: { findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
  user: {
    findUnique: jest.fn(),
  },
  like: {
    findMany: jest.fn(),
    upsert: jest.fn(),
    findUnique: jest.fn(),
    deleteMany: jest.fn(),
  },
  block: {
    findMany: jest.fn(),
    findFirst: jest.fn(),
  },
  report: {
    findMany: jest.fn(),
  },
  match: {
    upsert: jest.fn(),
    update: jest.fn(),
    findUnique: jest.fn(),
  },
  $queryRaw: jest.fn(),
  $transaction: jest.fn((cb: (tx: unknown) => unknown) => cb(mockPrisma)),
};

const mockProfiles = [
  {
    userId: 'user-alice',
    displayName: 'Alice',
    dateOfBirth: new Date('1997-03-20'),
    gender: 'FEMALE',
    bio: 'Love hiking',
    datingMode: 'OPEN_TO_EITHER',
    karmaScore: 1200,
    gentlemanBadge: false,
    ladyBadge: true,
    ghostingFlag: false,
    photos: [
      { id: 'photo-alice', url: 'https://example.com/alice.jpg', isPrimary: true, order: 0 },
    ],
    user: { id: 'user-alice', subscriptionTier: 'FREE', soulIdVerified: true },
  },
  {
    userId: 'user-bob',
    displayName: 'Bob',
    dateOfBirth: new Date('1995-08-15'),
    gender: 'MALE',
    bio: 'Coffee enthusiast',
    datingMode: 'OPEN_TO_EITHER',
    karmaScore: 1050,
    gentlemanBadge: true,
    ladyBadge: false,
    soulIdVerified: false,
    ghostingFlag: false,
    photos: [],
    user: { id: 'user-bob', subscriptionTier: 'PREMIUM' },
  },
];

/** The like itself runs in the first transaction (daily allowance, T-197); the match is the second. */
const matchTransaction = (tx: unknown) =>
  mockPrisma.$transaction
    .mockImplementationOnce((cb: (t: unknown) => unknown) => cb(mockPrisma))
    .mockImplementationOnce((cb: (t: unknown) => unknown) => cb(tx));

const mockPassUndo = { record: jest.fn(), clear: jest.fn() };

const mockNotifications = {
  notifyNewMatch: jest.fn(),
};

describe('DiscoveryService', () => {
  let service: DiscoveryService;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockNotifications.notifyNewMatch.mockResolvedValue(undefined);
    mockPassUndo.record.mockResolvedValue(undefined);
    mockPassUndo.clear.mockResolvedValue(undefined);
    mockPrisma.$queryRaw.mockResolvedValue([{ locked: 1 }]);
    mockPrisma.like.findMany.mockResolvedValue([]);
    mockPrisma.photo.findMany.mockResolvedValue([]);
    mockPrisma.profilePrompt.findMany.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DiscoveryService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: mockNotifications },
        { provide: PassUndoService, useValue: mockPassUndo },
        { provide: VaultMigrationService, useValue: { ensureMigrated: jest.fn() } },
      ],
    }).compile();

    service = module.get<DiscoveryService>(DiscoveryService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ============================================
  // DISCOVERY FEED
  // ============================================
  describe('getDiscoveryFeed', () => {
    beforeEach(() => {
      mockPrisma.block.findMany.mockResolvedValue([]);
      mockPrisma.report.findMany.mockResolvedValue([]);
      mockPrisma.like.findMany.mockResolvedValue([]);
    });

    it('leaves paused users out of the feed (T-075)', async () => {
      mockPrisma.profile.findMany.mockResolvedValue([]);

      await service.getDiscoveryFeed('user-me');

      expect(mockPrisma.profile.findMany.mock.calls[0][0].where.user).toEqual(
        expect.objectContaining({ profilePausedAt: null })
      );
    });

    it('should return profiles for discovery', async () => {
      mockPrisma.profile.findMany.mockResolvedValue(mockProfiles);

      const result = await service.getDiscoveryFeed('user-me');

      expect(result).toHaveProperty('profiles');
      expect(result).toHaveProperty('remainingPicks');
      expect(result).toHaveProperty('dailyLimit');
      expect(result.profiles).toHaveLength(2);
    });

    it('should expose the photo id so a photo like can target it', async () => {
      mockPrisma.profile.findMany.mockResolvedValue([mockProfiles[0]]);

      const result = await service.getDiscoveryFeed('user-me');

      expect(result.profiles[0]?.photos).toEqual([
        { id: 'photo-alice', url: 'https://example.com/alice.jpg', isPrimary: true, order: 0 },
      ]);
    });

    it('should exclude users blocked in either direction', async () => {
      mockPrisma.block.findMany.mockResolvedValue([
        { blockerUserId: 'user-me', blockedUserId: 'user-i-blocked' },
        { blockerUserId: 'user-blocked-me', blockedUserId: 'user-me' },
      ]);
      mockPrisma.profile.findMany.mockResolvedValue([]);

      await service.getDiscoveryFeed('user-me');

      const where = mockPrisma.profile.findMany.mock.calls[0][0].where;
      expect(where.userId.notIn).toEqual(
        expect.arrayContaining(['user-me', 'user-i-blocked', 'user-blocked-me'])
      );
      expect(mockPrisma.block.findMany.mock.calls[0][0].where.OR).toEqual([
        { blockerUserId: 'user-me' },
        { blockedUserId: 'user-me' },
      ]);
    });

    it('should only include ACTIVE, non-deleted accounts', async () => {
      mockPrisma.profile.findMany.mockResolvedValue([]);

      await service.getDiscoveryFeed('user-me');

      const where = mockPrisma.profile.findMany.mock.calls[0][0].where;
      expect(where.user).toEqual({
        accountStatus: 'ACTIVE',
        deletedAt: null,
        profilePausedAt: null,
      });
    });

    it('should return 10 daily picks for free users', async () => {
      mockPrisma.profile.findMany.mockResolvedValue([]);

      const result = await service.getDiscoveryFeed('user-me', false);

      expect(result.dailyLimit).toBe(10);
    });

    it('should return 25 daily picks for premium users', async () => {
      mockPrisma.profile.findMany.mockResolvedValue([]);

      const result = await service.getDiscoveryFeed('user-me', true);

      expect(result.dailyLimit).toBe(25);
    });

    it('should calculate remaining picks based on likes sent', async () => {
      mockPrisma.like.findMany.mockResolvedValue([
        { fromUserId: 'user-me', toUserId: 'u1' },
        { fromUserId: 'user-me', toUserId: 'u2' },
        { fromUserId: 'user-me', toUserId: 'u3' },
      ]);
      mockPrisma.profile.findMany.mockResolvedValue([]);

      const result = await service.getDiscoveryFeed('user-me', false);

      expect(result.remainingPicks).toBe(7); // 10 - 3
    });

    it('should extract badges from profile', async () => {
      mockPrisma.profile.findMany.mockResolvedValue([mockProfiles[0]]);

      const result = await service.getDiscoveryFeed('user-me');

      const aliceProfile = result.profiles[0];
      expect(aliceProfile?.badges).toContain('verified');
      expect(aliceProfile?.badges).toContain('lady');
    });

    describe('selfie badge is bound to the lead photo', () => {
      const bob = (photos: any[], user: Record<string, unknown>) => ({
        ...mockProfiles[1],
        photos,
        user: { id: 'user-bob', soulIdVerified: false, ...user },
      });
      const p = (id: string, extra: Record<string, unknown> = {}) => ({
        id,
        url: `https://cdn/${id}.jpg`,
        isPrimary: false,
        order: 0,
        createdAt: new Date('2026-01-01T00:00:00Z'),
        ...extra,
      });
      const badgesFor = async (profile: unknown) => {
        mockPrisma.profile.findMany.mockResolvedValue([profile]);
        return (await service.getDiscoveryFeed('user-me')).profiles[0]?.badges;
      };

      it('shows the badge when the verified photo is the primary', async () => {
        const badges = await badgesFor(
          bob([p('mine', { isPrimary: true }), p('other', { order: 1 })], {
            photoVerified: true,
            photoVerifiedPhotoId: 'mine',
          })
        );

        expect(badges).toContain('verified');
      });

      it('shows the badge when the verified photo leads by order and none is primary', async () => {
        const badges = await badgesFor(
          bob([p('mine', { order: 0 }), p('other', { order: 1 })], {
            photoVerified: true,
            photoVerifiedPhotoId: 'mine',
          })
        );

        expect(badges).toContain('verified');
      });

      it('hides the badge when a different photo is the lead now (stolen photo made primary)', async () => {
        const badges = await badgesFor(
          bob([p('mine', { order: 0 }), p('stolen', { order: 1, isPrimary: true })], {
            photoVerified: true,
            photoVerifiedPhotoId: 'mine',
          })
        );

        expect(badges).not.toContain('verified');
      });

      it('hides the badge when the verified photo no longer exists', async () => {
        const badges = await badgesFor(
          bob([p('stolen', { isPrimary: true })], {
            photoVerified: true,
            photoVerifiedPhotoId: 'deleted',
          })
        );

        expect(badges).not.toContain('verified');
      });

      it('hides the badge for a pre-migration row (flag set, no verified photo id)', async () => {
        const badges = await badgesFor(
          bob([p('mine', { isPrimary: true })], { photoVerified: true, photoVerifiedPhotoId: null })
        );

        expect(badges).not.toContain('verified');
      });

      it('Soul ID (ZKP) verification still earns the badge independently of photos', async () => {
        const badges = await badgesFor(
          bob([p('any')], {
            photoVerified: false,
            photoVerifiedPhotoId: null,
            soulIdVerified: true,
          })
        );

        expect(badges).toContain('verified');
      });

      it('loads what it needs to decide: photo ids, creation time and the verified photo id', async () => {
        mockPrisma.profile.findMany.mockResolvedValue([]);

        await service.getDiscoveryFeed('user-me');

        const select = mockPrisma.profile.findMany.mock.calls[0][0].select;
        expect(select.photos.select).toMatchObject({ id: true, createdAt: true, isPrimary: true });
        expect(select.user.select).toMatchObject({
          photoVerified: true,
          photoVerifiedPhotoId: true,
          soulIdVerified: true,
        });
      });
    });

    describe('details and distance (T-114)', () => {
      const AMSTERDAM = { latitude: 52.3676, longitude: 4.9041 };
      const UTRECHT = { latitude: 52.0907, longitude: 5.1214 };

      /** Every key at any depth. */
      const keysOf = (value: unknown, seen: string[] = []): string[] => {
        if (Array.isArray(value)) value.forEach((v) => keysOf(v, seen));
        else if (value && typeof value === 'object' && !(value instanceof Date)) {
          for (const [k, v] of Object.entries(value)) {
            seen.push(k);
            keysOf(v, seen);
          }
        }
        return seen;
      };

      beforeEach(() => {
        mockPrisma.profile.findUnique.mockResolvedValue(AMSTERDAM);
      });

      afterEach(() => {
        mockPrisma.profile.findUnique.mockReset();
      });

      it('selects with an explicit allow-list (no include, no private columns)', async () => {
        mockPrisma.profile.findMany.mockResolvedValue([]);

        await service.getDiscoveryFeed('user-me');

        const args = mockPrisma.profile.findMany.mock.calls[0][0];
        expect(args.include).toBeUndefined();
        expect(args.select).toMatchObject({ userId: true, heightCm: true, religionVisible: true });
        for (const key of [
          'routinePatterns',
          'routineHash',
          'voiceSignature',
          'ghostingFlag',
          'voiceNoteUrl',
          'livePhotoUrl',
        ]) {
          expect(args.select).not.toHaveProperty(key);
        }
      });

      it('loads the viewer position once, not per card', async () => {
        mockPrisma.profile.findMany.mockResolvedValue(mockProfiles);

        await service.getDiscoveryFeed('user-me');

        expect(mockPrisma.profile.findUnique).toHaveBeenCalledTimes(1);
        expect(mockPrisma.profile.findUnique).toHaveBeenCalledWith({
          where: { userId: 'user-me' },
          select: VIEWER_FILTER_SELECT, // also the fields other people's dealbreakers read (T-217)
        });
      });

      it('gives every card a details object, empty when nothing is set', async () => {
        mockPrisma.profile.findMany.mockResolvedValue(mockProfiles);

        const result = await service.getDiscoveryFeed('user-me');

        expect(result.profiles.map((p) => p.details)).toEqual([{}, {}]);
      });

      it('shows set details and honours the religion/politics visibility rules', async () => {
        mockPrisma.profile.findMany.mockResolvedValue([
          {
            ...mockProfiles[0],
            heightCm: 170,
            interests: ['hiking'],
            religion: 'AGNOSTIC',
            religionVisible: true,
            politics: 'LEFT',
            politicsVisible: false,
          },
        ]);

        const [card] = (await service.getDiscoveryFeed('user-me')).profiles;

        expect(card!.details).toEqual({
          heightCm: 170,
          interests: ['hiking'],
          religion: 'AGNOSTIC',
        });
      });

      it('adds distanceKm in whole km (renamed from distance) when both positions are known', async () => {
        mockPrisma.profile.findMany.mockResolvedValue([{ ...mockProfiles[0], ...UTRECHT }]);

        const [card] = (await service.getDiscoveryFeed('user-me')).profiles;

        expect(card!.distanceKm).toBeGreaterThanOrEqual(34);
        expect(card!.distanceKm).toBeLessThanOrEqual(36);
        expect(Number.isInteger(card!.distanceKm)).toBe(true);
        expect(card).not.toHaveProperty('distance');
      });

      it('omits distanceKm when the viewer or the card has no position', async () => {
        mockPrisma.profile.findMany.mockResolvedValue([
          { ...mockProfiles[0], ...UTRECHT },
          { ...mockProfiles[1], latitude: null, longitude: null },
        ]);
        mockPrisma.profile.findUnique.mockResolvedValue({ latitude: null, longitude: null });

        const result = await service.getDiscoveryFeed('user-me');
        expect(result.profiles.every((p) => !('distanceKm' in p))).toBe(true);

        mockPrisma.profile.findUnique.mockResolvedValue(null);
        const noProfile = await service.getDiscoveryFeed('user-me');
        expect(noProfile.profiles.every((p) => !('distanceKm' in p))).toBe(true);
      });

      it('caps far away cards at 100', async () => {
        mockPrisma.profile.findMany.mockResolvedValue([
          { ...mockProfiles[0], latitude: 40.7128, longitude: -74.006 },
        ]);

        const [card] = (await service.getDiscoveryFeed('user-me')).profiles;

        expect(card!.distanceKm).toBe(100);
      });

      it('never leaks lat/lng/latitude/longitude at any depth, even when rows carry them', async () => {
        mockPrisma.profile.findMany.mockResolvedValue(
          mockProfiles.map((p) => ({
            ...p,
            ...UTRECHT,
            heightCm: 180,
            religion: 'AGNOSTIC',
            religionVisible: true,
          }))
        );

        const result = await service.getDiscoveryFeed('user-me');

        const keys = keysOf(result);
        for (const forbidden of ['lat', 'lng', 'latitude', 'longitude']) {
          expect(keys).not.toContain(forbidden);
        }
        const json = JSON.stringify(result);
        expect(json).not.toContain('52.0907');
        expect(json).not.toContain('5.1214');
        // the visible flags are inputs to the rule, never part of the output
        expect(keys).not.toContain('religionVisible');
        expect(keys).not.toContain('politicsVisible');
      });
    });

    it('should calculate age from date of birth', async () => {
      mockPrisma.profile.findMany.mockResolvedValue([mockProfiles[0]]);

      const result = await service.getDiscoveryFeed('user-me');

      // Alice born 1997-03-20, test runs in 2026-02-07
      expect(result.profiles[0]?.age).toBeGreaterThanOrEqual(28);
      expect(result.profiles[0]?.age).toBeLessThanOrEqual(29);
    });
  });

  // ============================================
  // LIKE PROFILE
  // ============================================
  describe('likeProfile', () => {
    const activeTarget = { id: 'user-target', accountStatus: 'ACTIVE', deletedAt: null };
    const future = () => new Date(Date.now() + 60 * 60 * 1000);

    beforeEach(() => {
      mockPrisma.block.findFirst.mockResolvedValue(null);
      mockPrisma.match.findUnique.mockResolvedValue(null); // no earlier match
      mockPrisma.like.findMany.mockResolvedValue([]); // nothing liked today yet (T-197)
      mockPrisma.$queryRaw.mockResolvedValue([{ locked: 1 }]);
    });

    it('should create a like with 72h expiry', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(activeTarget);
      mockPrisma.like.upsert.mockResolvedValue({ id: 'like-1' });
      mockPrisma.like.findUnique.mockResolvedValue(null); // No mutual like

      const result = await service.likeProfile('user-me', 'user-target');

      expect(result.success).toBe(true);
      expect(result.isMatch).toBe(false);
      expect(mockPrisma.like.upsert).toHaveBeenCalled();
    });

    describe('profile pause (T-075)', () => {
      const codeOf = async (p: Promise<unknown>) => {
        try {
          await p;
        } catch (e) {
          return e as { getStatus(): number; getResponse(): { code?: string; message?: string } };
        }
        return undefined;
      };

      it('refuses a like to a paused user with the same 404 as a missing user', async () => {
        mockPrisma.user.findUnique.mockImplementation(({ where }: any) =>
          asPromise(() =>
            where.id === 'user-target'
              ? { ...activeTarget, profilePausedAt: new Date() }
              : activeTarget
          )
        );
        const paused = await codeOf(service.likeProfile('user-me', 'user-target'));

        mockPrisma.user.findUnique.mockImplementation(({ where }: any) =>
          Promise.resolve(where.id === 'user-target' ? null : activeTarget)
        );
        const missing = await codeOf(service.likeProfile('user-me', 'user-target'));

        expect(paused?.getStatus()).toBe(404);
        expect(paused?.getResponse()).toEqual(missing?.getResponse());
        expect(mockPrisma.like.upsert).not.toHaveBeenCalled();
      });

      it('refuses a new like from a paused user with 409 PROFILE_PAUSED', async () => {
        mockPrisma.user.findUnique.mockImplementation(({ where }: any) =>
          asPromise(() => (where.id === 'user-me' ? { profilePausedAt: new Date() } : activeTarget))
        );
        const error = await codeOf(service.likeProfile('user-me', 'user-target'));

        expect(error?.getStatus()).toBe(409);
        expect(error?.getResponse().code).toBe('PROFILE_PAUSED');
        expect(mockPrisma.like.upsert).not.toHaveBeenCalled();
      });

      it('still likes normally when neither side is paused', async () => {
        mockPrisma.user.findUnique.mockResolvedValue({ ...activeTarget, profilePausedAt: null });
        mockPrisma.like.upsert.mockResolvedValue({ id: 'like-1' });
        mockPrisma.like.findUnique.mockResolvedValue(null);

        await expect(service.likeProfile('user-me', 'user-target')).resolves.toMatchObject({
          success: true,
        });
      });
    });

    it('should detect mutual match', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(activeTarget);
      mockPrisma.like.upsert.mockResolvedValue({ id: 'like-1' });
      mockPrisma.like.findUnique.mockResolvedValue({ id: 'like-mutual', expiresAt: future() });
      mockPrisma.match.upsert.mockResolvedValue({ id: 'match-001', status: 'ACTIVE' });

      const result = await service.likeProfile('user-me', 'user-target');

      expect(result.success).toBe(true);
      expect(result.isMatch).toBe(true);
      expect(result.matchId).toBe('match-001');
    });

    it('stores the match pair in code-unit order, not locale order', async () => {
      // localeCompare puts 'user-é' first; the pair must follow the default sort.
      mockPrisma.user.findUnique.mockResolvedValue({ ...activeTarget, id: 'user-f' });
      mockPrisma.like.upsert.mockResolvedValue({ id: 'like-1' });
      mockPrisma.like.findUnique.mockResolvedValue({ id: 'like-mutual', expiresAt: future() });
      mockPrisma.match.upsert.mockResolvedValue({ id: 'match-001', status: 'ACTIVE' });

      await service.likeProfile('user-é', 'user-f');

      expect(mockPrisma.match.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { user1Id_user2Id: { user1Id: 'user-f', user2Id: 'user-é' } },
        })
      );
    });

    describe('content-level like (T-070)', () => {
      const PHOTO = '660e8400-e29b-41d4-a716-446655440000';
      const codeOf = async (p: Promise<unknown>) => {
        try {
          await p;
        } catch (e) {
          return (e as BadRequestException).getResponse() as { code?: string };
        }
        return undefined;
      };

      beforeEach(() => {
        mockPrisma.user.findUnique.mockResolvedValue(activeTarget);
        mockPrisma.like.upsert.mockResolvedValue({ id: 'like-1', createdAt: new Date() });
        mockPrisma.like.findUnique.mockResolvedValue(null);
        mockPrisma.photo.findFirst.mockResolvedValue({ id: PHOTO });
        mockPrisma.profilePrompt.findFirst.mockResolvedValue({ id: 'prompt-1' });
        mockPrisma.profile.findUnique.mockResolvedValue({ voiceNoteUrl: 'https://cdn/v.m4a' });
      });

      it('old body (no content) still works and stores a whole-profile like', async () => {
        const result = await service.likeProfile('user-me', 'user-target');

        expect(result).toEqual({ success: true, isMatch: false });
        const arg = mockPrisma.like.upsert.mock.calls[0][0];
        const empty = { targetType: null, targetId: null, note: null, privateNote: null };
        expect(arg.create).toMatchObject(empty);
        expect(arg.update).toMatchObject(empty);
        expect(mockPrisma.photo.findFirst).not.toHaveBeenCalled();
      });

      it('a repeated like clears an earlier dismissal (T-119)', async () => {
        await service.likeProfile('user-me', 'user-target');

        const arg = mockPrisma.like.upsert.mock.calls[0][0];
        expect(arg.update.dismissedAt).toBeNull();
        expect(arg.create).not.toHaveProperty('dismissedAt');
      });

      it('a repeated like overwrites all content fields and resets createdAt', async () => {
        const before = Date.now();
        await service.likeProfile('user-me', 'user-target', { note: 'Only a note' });

        const arg = mockPrisma.like.upsert.mock.calls[0][0];
        expect(arg.update).toMatchObject({
          note: 'Only a note',
          targetType: null,
          targetId: null,
          privateNote: null,
        });
        expect(arg.update.createdAt.getTime()).toBeGreaterThanOrEqual(before);
        expect(arg.update.expiresAt.getTime()).toBeGreaterThan(before);
      });

      it('stores the target and both notes', async () => {
        await service.likeProfile('user-me', 'user-target', {
          targetType: 'photo',
          targetId: PHOTO,
          note: 'Great trail',
          privateNote: 'ask about Lisbon',
        });

        expect(mockPrisma.photo.findFirst).toHaveBeenCalledWith({
          where: { id: PHOTO, profile: { userId: 'user-target' } },
          select: { id: true },
        });
        expect(mockPrisma.like.upsert.mock.calls[0][0].create).toMatchObject({
          targetType: 'photo',
          targetId: PHOTO,
          note: 'Great trail',
          privateNote: 'ask about Lisbon',
        });
      });

      it("rejects another user's photo with LIKE_TARGET_INVALID and writes nothing", async () => {
        mockPrisma.photo.findFirst.mockResolvedValue(null);

        const body = await codeOf(
          service.likeProfile('user-me', 'user-target', { targetType: 'photo', targetId: PHOTO })
        );

        expect(body?.code).toBe('LIKE_TARGET_INVALID');
        expect(mockPrisma.like.upsert).not.toHaveBeenCalled();
      });

      it('rejects a missing or removed prompt with LIKE_TARGET_INVALID', async () => {
        mockPrisma.profilePrompt.findFirst.mockResolvedValue(null);

        const body = await codeOf(
          service.likeProfile('user-me', 'user-target', { targetType: 'prompt', targetId: PHOTO })
        );

        expect(body?.code).toBe('LIKE_TARGET_INVALID');
      });

      it('answers identically for a foreign id and a nonexistent id', async () => {
        mockPrisma.photo.findFirst.mockResolvedValue(null);
        const first = await codeOf(
          service.likeProfile('user-me', 'user-target', { targetType: 'photo', targetId: PHOTO })
        );
        const second = await codeOf(
          service.likeProfile('user-me', 'user-target', {
            targetType: 'photo',
            targetId: '770e8400-e29b-41d4-a716-446655440000',
          })
        );
        expect(first).toEqual(second);
      });

      it('rejects photo/prompt without an id', async () => {
        const body = await codeOf(
          service.likeProfile('user-me', 'user-target', { targetType: 'photo' })
        );
        expect(body?.code).toBe('LIKE_TARGET_INVALID');
      });

      it('accepts voice without an id when the profile has a voice note', async () => {
        await service.likeProfile('user-me', 'user-target', { targetType: 'voice' });

        expect(mockPrisma.like.upsert.mock.calls[0][0].create).toMatchObject({
          targetType: 'voice',
          targetId: null,
        });
      });

      it('rejects voice when the profile has no voice note', async () => {
        mockPrisma.profile.findUnique.mockResolvedValue({ voiceNoteUrl: null });

        const body = await codeOf(
          service.likeProfile('user-me', 'user-target', { targetType: 'voice' })
        );
        expect(body?.code).toBe('LIKE_TARGET_INVALID');
      });

      it('requires a voice answer when voice comes with an id', async () => {
        await service.likeProfile('user-me', 'user-target', {
          targetType: 'voice',
          targetId: PHOTO,
        });

        expect(mockPrisma.profilePrompt.findFirst.mock.calls[0][0].where).toMatchObject({
          voiceUrl: { not: null },
        });
      });

      it('returns the note of the mutual like as openingContext, never a private note', async () => {
        mockPrisma.like.upsert.mockResolvedValue({
          id: 'like-1',
          createdAt: new Date('2026-11-28T10:00:00Z'),
          note: null,
          privateNote: 'secret',
        });
        mockPrisma.like.findUnique.mockResolvedValue({
          id: 'like-m',
          expiresAt: future(),
          createdAt: new Date('2026-11-28T09:00:00Z'),
          fromUserId: 'user-target',
          note: 'Love your dog',
          targetType: 'photo',
          targetId: PHOTO,
          privateNote: 'their secret',
        });
        mockPrisma.match.upsert.mockResolvedValue({ id: 'match-001', status: 'ACTIVE' });

        const result = await service.likeProfile('user-me', 'user-target');

        expect(result.openingContext).toEqual({
          fromUserId: 'user-target',
          note: 'Love your dog',
          target: { type: 'photo', id: PHOTO },
        });
        expect(JSON.stringify(result)).not.toContain('secret');
      });

      it('puts the liked prompt itself and the comment into the openingContext of a match (T-218)', async () => {
        const PROMPT = '770e8400-e29b-41d4-a716-446655440000';
        mockPrisma.like.upsert.mockResolvedValue({
          id: 'like-1',
          createdAt: new Date('2026-11-30T10:00:00Z'),
          note: null,
          targetType: null,
          targetId: null,
        });
        mockPrisma.like.findUnique.mockResolvedValue({
          id: 'like-m',
          expiresAt: future(),
          createdAt: new Date('2026-11-30T09:00:00Z'),
          fromUserId: 'user-target',
          note: 'Same here',
          targetType: 'prompt',
          targetId: PROMPT,
        });
        mockPrisma.match.upsert.mockResolvedValue({ id: 'match-001', status: 'ACTIVE' });
        // The prompt the target liked is one of mine (the liked person is the caller).
        mockPrisma.profilePrompt.findMany.mockResolvedValue([
          {
            id: PROMPT,
            answer: 'Long walks',
            prompt: { text: 'My perfect day' },
            profile: { userId: 'user-me' },
          },
        ]);

        const result = await service.likeProfile('user-me', 'user-target');

        expect(result.openingContext).toEqual({
          fromUserId: 'user-target',
          note: 'Same here',
          target: { type: 'prompt', id: PROMPT },
          item: { type: 'prompt', question: 'My perfect day', answer: 'Long walks' },
        });
      });

      it('omits openingContext when neither like has a note', async () => {
        mockPrisma.like.findUnique.mockResolvedValue({ id: 'like-m', expiresAt: future() });
        mockPrisma.match.upsert.mockResolvedValue({ id: 'match-001', status: 'ACTIVE' });

        const result = await service.likeProfile('user-me', 'user-target');

        expect(result).not.toHaveProperty('openingContext');
      });
    });

    describe('likes listings (T-070)', () => {
      beforeEach(() => {
        mockPrisma.block.findMany.mockResolvedValue([]);
      });

      it('sent likes skip blocked, deactivated and deleted recipients', async () => {
        mockPrisma.block.findMany.mockResolvedValue([
          { blockerUserId: 'user-me', blockedUserId: 'user-blocked' },
        ]);
        mockPrisma.like.findMany.mockResolvedValue([]);

        await service.getSentLikes('user-me');

        const where = mockPrisma.like.findMany.mock.calls[0][0].where;
        expect(where.toUserId).toEqual({ notIn: ['user-blocked'] });
        expect(where.toUser).toEqual({
          accountStatus: 'ACTIVE',
          deletedAt: null,
          profilePausedAt: null,
        });
      });

      it('getSentLikes warns without user ids when the list hits the cap', async () => {
        const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
        mockPrisma.like.findMany.mockResolvedValue(
          Array.from({ length: 100 }, (_, i) => ({
            id: `l${i}`,
            toUserId: 'user-a',
            createdAt: new Date(),
            expiresAt: new Date(),
            targetType: null,
            targetId: null,
            note: null,
            privateNote: null,
          }))
        );

        await service.getSentLikes('user-me');

        expect(warn).toHaveBeenCalledTimes(1);
        expect(String(warn.mock.calls[0]?.[0])).toContain('limit (100)');
        expect(String(warn.mock.calls[0]?.[0])).not.toContain('user-me');
        warn.mockRestore();
      });

      it('sent likes ignore dismissedAt: the liker never learns of a dismissal', async () => {
        mockPrisma.like.findMany.mockResolvedValue([]);

        await service.getSentLikes('user-me');

        expect(mockPrisma.like.findMany.mock.calls[0][0].where).not.toHaveProperty('dismissedAt');
      });

      it('leaves paused recipients out of sent likes (T-075)', async () => {
        mockPrisma.block.findMany.mockResolvedValue([]);
        mockPrisma.like.findMany.mockResolvedValue([]);

        await service.getSentLikes('user-me');

        expect(mockPrisma.like.findMany.mock.calls[0][0].where.toUser).toEqual({
          accountStatus: 'ACTIVE',
          deletedAt: null,
          profilePausedAt: null,
        });
      });

      it('sent likes include the private note for the liker', async () => {
        mockPrisma.like.findMany.mockResolvedValue([
          {
            id: 'l1',
            toUserId: 'user-a',
            createdAt: new Date(),
            expiresAt: new Date(),
            targetType: null,
            targetId: null,
            note: null,
            privateNote: 'mine',
          },
        ]);

        const result = await service.getSentLikes('user-me');

        expect(mockPrisma.like.findMany.mock.calls[0][0].where.fromUserId).toBe('user-me');
        expect(result.likes[0]).toMatchObject({ privateNote: 'mine', target: null });
      });
    });

    describe('new-match push', () => {
      beforeEach(() => {
        mockPrisma.user.findUnique.mockResolvedValue(activeTarget);
        mockPrisma.like.upsert.mockResolvedValue({ id: 'like-1' });
        mockPrisma.like.findUnique.mockResolvedValue({ id: 'like-mutual', expiresAt: future() });
        mockPrisma.match.upsert.mockResolvedValue({ id: 'match-001', status: 'ACTIVE' });
      });

      it('notifies both users (sorted ids) after a brand-new match', async () => {
        await service.likeProfile('user-me', 'user-target');

        expect(mockNotifications.notifyNewMatch).toHaveBeenCalledTimes(1);
        expect(mockNotifications.notifyNewMatch).toHaveBeenCalledWith(
          'user-me',
          'user-target',
          'match-001'
        );
      });

      it('runs after the transaction has committed', async () => {
        const order: string[] = [];
        mockPrisma.$transaction.mockImplementationOnce(async (cb: (t: unknown) => unknown) => {
          const result = await cb(mockPrisma);
          order.push('commit');
          return result;
        });
        mockNotifications.notifyNewMatch.mockImplementation(() =>
          asPromise(() => {
            order.push('push');
          })
        );

        await service.likeProfile('user-me', 'user-target');

        expect(order).toEqual(['commit', 'push']);
      });

      it('does not push again when the match already existed', async () => {
        mockPrisma.match.findUnique.mockResolvedValue({ id: 'match-001' });

        const result = await service.likeProfile('user-me', 'user-target');

        expect(result.isMatch).toBe(true);
        expect(mockNotifications.notifyNewMatch).not.toHaveBeenCalled();
      });

      it('does not push when no match is made', async () => {
        mockPrisma.like.findUnique.mockResolvedValue(null);

        await service.likeProfile('user-me', 'user-target');

        expect(mockNotifications.notifyNewMatch).not.toHaveBeenCalled();
      });

      it('does not push for a BLOCKED match', async () => {
        mockPrisma.match.upsert.mockResolvedValue({ id: 'match-001', status: 'BLOCKED' });

        await service.likeProfile('user-me', 'user-target');

        expect(mockNotifications.notifyNewMatch).not.toHaveBeenCalled();
      });

      it('a push failure never breaks the like', async () => {
        mockNotifications.notifyNewMatch.mockRejectedValue(new Error('expo down'));

        const result = await service.likeProfile('user-me', 'user-target');

        expect(result).toEqual({ success: true, isMatch: true, matchId: 'match-001' });
      });
    });

    it('should throw NotFoundException when target user does not exist', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.likeProfile('user-me', 'nonexistent')).rejects.toThrow(
        NotFoundException
      );
    });

    it.each(['SUSPENDED', 'BANNED', 'DELETED'])(
      'should refuse to like a %s account and create nothing',
      async (accountStatus) => {
        mockPrisma.user.findUnique.mockResolvedValue({ ...activeTarget, accountStatus });

        await expect(service.likeProfile('user-me', 'user-target')).rejects.toThrow(
          NotFoundException
        );
        expect(mockPrisma.like.upsert).not.toHaveBeenCalled();
        expect(mockPrisma.match.upsert).not.toHaveBeenCalled();
      }
    );

    it('should refuse to like when a block exists in either direction', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(activeTarget);
      mockPrisma.block.findFirst.mockResolvedValue({ id: 'block-1' });

      await expect(service.likeProfile('user-me', 'user-target')).rejects.toThrow(
        NotFoundException
      );
      expect(mockPrisma.block.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { blockerUserId: 'user-me', blockedUserId: 'user-target' },
              { blockerUserId: 'user-target', blockedUserId: 'user-me' },
            ],
          },
        })
      );
      expect(mockPrisma.like.upsert).not.toHaveBeenCalled();
      expect(mockPrisma.match.upsert).not.toHaveBeenCalled();
    });

    it('should ignore an expired mutual like', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(activeTarget);
      mockPrisma.like.upsert.mockResolvedValue({ id: 'like-1' });
      mockPrisma.like.findUnique.mockResolvedValue({
        id: 'like-old',
        expiresAt: new Date(Date.now() - 1000),
      });

      const result = await service.likeProfile('user-me', 'user-target');

      expect(result.isMatch).toBe(false);
      expect(mockPrisma.match.upsert).not.toHaveBeenCalled();
    });

    it('should not revive a BLOCKED match', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(activeTarget);
      mockPrisma.like.upsert.mockResolvedValue({ id: 'like-1' });
      mockPrisma.like.findUnique.mockResolvedValue({ id: 'like-mutual', expiresAt: future() });
      mockPrisma.match.upsert.mockResolvedValue({ id: 'match-001', status: 'BLOCKED' });

      const result = await service.likeProfile('user-me', 'user-target');

      expect(result).toEqual({ success: true, isMatch: false });
    });

    it('should reject liking an UPPERCASE copy of your own id (Postgres UUIDs are case-insensitive)', async () => {
      const uuid = '550e8400-e29b-41d4-a716-446655440000';

      await expect(service.likeProfile(uuid, uuid.toUpperCase())).rejects.toThrow(
        BadRequestException
      );
      await expect(service.likeProfile(uuid.toUpperCase(), uuid)).rejects.toThrow(
        BadRequestException
      );

      expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
      expect(mockPrisma.like.upsert).not.toHaveBeenCalled();
    });

    it('should reject when the looked-up target row is the liker', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ ...activeTarget, id: 'USER-ME' });

      await expect(service.likeProfile('user-me', 'alias-of-me')).rejects.toThrow(
        BadRequestException
      );

      expect(mockPrisma.like.upsert).not.toHaveBeenCalled();
    });

    it('should look up and store the lowercase target id', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(activeTarget);
      mockPrisma.like.upsert.mockResolvedValue({ id: 'like-1' });
      mockPrisma.like.findUnique.mockResolvedValue(null);

      await service.likeProfile('USER-ME', 'USER-TARGET');

      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({ where: { id: 'user-target' } });
      expect(mockPrisma.like.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({ fromUserId: 'user-me', toUserId: 'user-target' }),
        })
      );
    });

    it('should reject liking yourself with 400 before touching the database', async () => {
      await expect(service.likeProfile('user-me', 'user-me')).rejects.toThrow(BadRequestException);

      expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
      expect(mockPrisma.like.upsert).not.toHaveBeenCalled();
      expect(mockPrisma.match.upsert).not.toHaveBeenCalled();
    });

    describe('block / like race', () => {
      beforeEach(() => {
        mockPrisma.user.findUnique.mockResolvedValue(activeTarget);
        mockPrisma.like.upsert.mockResolvedValue({ id: 'like-1' });
        mockPrisma.like.findUnique.mockResolvedValue({ id: 'like-mutual', expiresAt: future() });
        // 1st check (before the like) finds nothing; the block lands afterwards
        mockPrisma.block.findFirst.mockResolvedValueOnce(null);
      });

      it('deletes the just-written like and throws 404 when a block lands between check and upsert (T-191)', async () => {
        mockPrisma.block.findFirst.mockReset();
        mockPrisma.block.findFirst
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ id: 'block-late' });

        await expect(service.likeProfile('user-me', 'user-target')).rejects.toThrow(
          NotFoundException
        );

        expect(mockPrisma.like.deleteMany).toHaveBeenCalledWith({ where: { id: 'like-1' } });
        expect(mockPrisma.like.findUnique).not.toHaveBeenCalled();
        expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1); // the like only, no match
        expect(mockPrisma.match.upsert).not.toHaveBeenCalled();
        expect(mockNotifications.notifyNewMatch).not.toHaveBeenCalled();
      });

      it('keeps the like when the post-upsert re-check finds no block', async () => {
        const tx = {
          match: {
            upsert: jest.fn().mockResolvedValue({ id: 'match-001', status: 'ACTIVE' }),
            update: jest.fn(),
            findUnique: jest.fn().mockResolvedValue(null),
          },
          block: { findFirst: jest.fn().mockResolvedValue(null) },
        };
        matchTransaction(tx);

        await service.likeProfile('user-me', 'user-target');

        expect(mockPrisma.like.deleteMany).not.toHaveBeenCalled();
      });

      it('upserts the match and re-checks the block inside one transaction', async () => {
        const tx = {
          match: {
            upsert: jest.fn().mockResolvedValue({ id: 'match-001', status: 'ACTIVE' }),
            update: jest.fn(),
            findUnique: jest.fn().mockResolvedValue(null),
          },
          block: { findFirst: jest.fn().mockResolvedValue(null) },
        };
        matchTransaction(tx);

        const result = await service.likeProfile('user-me', 'user-target');

        expect(result).toEqual({ success: true, isMatch: true, matchId: 'match-001' });
        expect(mockPrisma.$transaction).toHaveBeenCalledTimes(2);
        expect(tx.match.upsert).toHaveBeenCalledTimes(1);
        expect(tx.block.findFirst).toHaveBeenCalledWith({
          where: {
            OR: [
              { blockerUserId: 'user-me', blockedUserId: 'user-target' },
              { blockerUserId: 'user-target', blockedUserId: 'user-me' },
            ],
          },
          select: { id: true },
        });
        // nothing ran outside the transaction after the first check
        expect(mockPrisma.match.upsert).not.toHaveBeenCalled();
        expect(mockPrisma.block.findFirst).toHaveBeenCalledTimes(2); // pre-check + post-upsert
      });

      it('creates no match row when a block appeared meanwhile (T-119 race)', async () => {
        const tx = {
          match: {
            upsert: jest.fn(),
            update: jest.fn(),
            findUnique: jest.fn().mockResolvedValue(null),
          },
          block: { findFirst: jest.fn().mockResolvedValue({ id: 'block-late' }) },
        };
        matchTransaction(tx);

        const result = await service.likeProfile('user-me', 'user-target');

        expect(result).toEqual({ success: true, isMatch: false });
        expect(result).not.toHaveProperty('matchId');
        expect(tx.match.upsert).not.toHaveBeenCalled();
        expect(tx.match.update).not.toHaveBeenCalled();
      });

      it('marks an existing ACTIVE match BLOCKED when a block appeared meanwhile', async () => {
        const tx = {
          match: {
            upsert: jest.fn(),
            update: jest.fn(),
            findUnique: jest.fn().mockResolvedValue({ id: 'match-001', status: 'ACTIVE' }),
          },
          block: { findFirst: jest.fn().mockResolvedValue({ id: 'block-late' }) },
        };
        matchTransaction(tx);

        const result = await service.likeProfile('user-me', 'user-target');

        expect(result).toEqual({ success: true, isMatch: false });
        expect(tx.match.upsert).not.toHaveBeenCalled();
        expect(tx.match.update).toHaveBeenCalledWith({
          where: { id: 'match-001' },
          data: { status: 'BLOCKED' },
        });
      });

      it('leaves an already non-ACTIVE match alone when blocked', async () => {
        const tx = {
          match: {
            upsert: jest.fn(),
            update: jest.fn(),
            findUnique: jest.fn().mockResolvedValue({ id: 'match-001', status: 'UNMATCHED' }),
          },
          block: { findFirst: jest.fn().mockResolvedValue({ id: 'block-late' }) },
        };
        matchTransaction(tx);

        const result = await service.likeProfile('user-me', 'user-target');

        expect(result).toEqual({ success: true, isMatch: false });
        expect(tx.match.upsert).not.toHaveBeenCalled();
        expect(tx.match.update).not.toHaveBeenCalled();
      });

      it('propagates a transaction failure instead of reporting a match', async () => {
        // the like transaction commits; the match transaction fails
        mockPrisma.$transaction
          .mockImplementationOnce((cb: (t: unknown) => unknown) => cb(mockPrisma))
          .mockRejectedValueOnce(new Error('serialization failure'));

        await expect(service.likeProfile('user-me', 'user-target')).rejects.toThrow(
          'serialization failure'
        );
      });
    });
  });

  // ============================================
  // PASS PROFILE
  // ============================================
  describe('passProfile', () => {
    it('should return success for pass action', async () => {
      const result = await service.passProfile('user-me', 'user-skip');

      expect(result).toHaveProperty('success', true);
    });

    it('records the pass as the one undoable step (T-120)', async () => {
      await service.passProfile('user-me', 'user-skip');

      expect(mockPassUndo.record).toHaveBeenCalledWith('user-me', 'user-skip');
    });

    it('refuses to pass on yourself (400) and records nothing, even with another letter case', async () => {
      await expect(service.passProfile('ABC-1', 'abc-1')).rejects.toBeInstanceOf(
        BadRequestException
      );
      expect(mockPassUndo.record).not.toHaveBeenCalled();
    });
  });

  describe('a like ends the undoable pass (T-120)', () => {
    it('clears the record when a like succeeds', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'user-b',
        accountStatus: 'ACTIVE',
        deletedAt: null,
        profilePausedAt: null,
      });
      mockPrisma.block.findFirst.mockResolvedValue(null);
      mockPrisma.like.upsert.mockResolvedValue({});
      mockPrisma.like.findUnique.mockResolvedValue(null);

      await service.likeProfile('user-a', 'user-b');

      expect(mockPassUndo.clear).toHaveBeenCalledWith('user-a');
    });

    it('keeps the record when the like is refused', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(service.likeProfile('user-a', 'user-b')).rejects.toBeInstanceOf(
        NotFoundException
      );
      expect(mockPassUndo.clear).not.toHaveBeenCalled();
    });
  });
});
