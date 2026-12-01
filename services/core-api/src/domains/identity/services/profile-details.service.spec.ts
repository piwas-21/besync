/**
 * ProfileService - profile details v1 (T-114): PATCH writes, public details, coarse distance.
 */

import { ProfileService } from './profile.service';

const VIEWER = 'viewer-1';
const OWNER = 'user-123';

const publicRow = (over: Record<string, unknown> = {}) => ({
  id: 'profile-123',
  userId: OWNER,
  displayName: 'John Doe',
  dateOfBirth: new Date('1995-05-15'),
  gender: 'male',
  bio: 'Hi',
  datingMode: 'OPEN_TO_EITHER',
  karmaScore: '5.0',
  gentlemanBadge: false,
  ladyBadge: false,
  badges: null,
  photos: [],
  prompts: [],
  user: { accountStatus: 'ACTIVE', deletedAt: null, profilePausedAt: null },
  ...over,
});

function createPrisma() {
  const prisma: Record<string, unknown> = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    profile: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
    },
    block: { findFirst: jest.fn().mockResolvedValue(null) },
    match: { findFirst: jest.fn() },
  };
  // The favorite interest write runs in a transaction (T-214): the callback gets the same mock.
  prisma.$transaction = jest.fn((fn: (tx: unknown) => unknown) => fn(prisma));
  return prisma as typeof prisma & {
    profile: Record<'findUnique' | 'findFirst' | 'findMany' | 'update', jest.Mock>;
    block: { findFirst: jest.Mock };
    match: { findFirst: jest.Mock };
  };
}

describe('ProfileService profile details (T-114)', () => {
  let prisma: ReturnType<typeof createPrisma>;
  let service: ProfileService;

  beforeEach(() => {
    prisma = createPrisma();
    service = new ProfileService(prisma as never, {} as never, {} as never);
  });

  describe('update', () => {
    const updateData = async (dto: Record<string, unknown>) => {
      prisma.profile.findUnique.mockResolvedValue({ id: 'p1', userId: OWNER });
      prisma.profile.update.mockResolvedValue({ id: 'p1', dateOfBirth: new Date('1995-05-15') });
      await service.update(OWNER, dto as never);
      return (prisma.profile.update.mock.calls[0]![0] as { data: Record<string, unknown> }).data;
    };

    it('writes the provided details and nothing else', async () => {
      const dto = {
        heightCm: 180,
        jobTitle: 'Chef',
        homeCity: 'Utrecht',
        educationLevel: 'MASTERS',
        exercise: 'ACTIVE',
        drinking: 'SOCIALLY',
        smoking: 'NEVER',
        kidsHas: 'NONE',
        kidsWants: 'OPEN',
        starSign: 'LEO',
        languages: ['nl'],
        interests: ['hiking'],
        lookingFor: ['kindness'],
      };

      expect(await updateData(dto)).toEqual(dto);
    });

    it('null clears a scalar; null and [] both store an empty list', async () => {
      const data = await updateData({
        heightCm: null,
        jobTitle: null,
        starSign: null,
        interests: null,
        languages: [],
      });

      expect(data).toEqual({
        heightCm: null,
        jobTitle: null,
        starSign: null,
        interests: [],
        languages: [],
      });
    });

    it('an absent key changes nothing', async () => {
      expect(await updateData({ bio: 'x' })).toEqual({ bio: 'x' });
    });

    it('never writes religion or politics, even if they slip through (sensitive endpoint only)', async () => {
      const data = await updateData({
        bio: 'x',
        religion: 'AGNOSTIC',
        politics: 'LEFT',
        religionVisible: true,
        politicsVisible: true,
      });

      expect(data).toEqual({ bio: 'x' });
    });

    it('gives the owner the stored details back (incl. religion: it is their own data)', async () => {
      prisma.profile.findUnique.mockResolvedValue({ id: 'p1' });
      prisma.profile.update.mockResolvedValue({
        id: 'p1',
        dateOfBirth: new Date('1995-05-15'),
        heightCm: 180,
        religion: 'AGNOSTIC',
        religionVisible: false,
      });

      const result = await service.update(OWNER, { heightCm: 180 } as never);

      expect(result).toMatchObject({ heightCm: 180, religion: 'AGNOSTIC', religionVisible: false });
    });
  });

  describe('findPublicById details and distance', () => {
    it('returns only the set details and hides religion/politics unless visible', async () => {
      prisma.profile.findFirst.mockResolvedValue(
        publicRow({
          heightCm: 180,
          jobTitle: 'Chef',
          interests: ['hiking'],
          languages: [],
          religion: 'AGNOSTIC',
          religionVisible: false,
          politics: 'CENTRE',
          politicsVisible: true,
        })
      );

      const result = await service.findPublicById(VIEWER, 'profile-123');

      expect(result.details).toEqual({
        heightCm: 180,
        jobTitle: 'Chef',
        interests: ['hiking'],
        politics: 'CENTRE',
      });
    });

    it('adds the coarse distance from an internal coordinate query, never the coordinates', async () => {
      prisma.profile.findFirst.mockResolvedValue(publicRow());
      prisma.profile.findMany.mockResolvedValue([
        { userId: VIEWER, latitude: 52.3676, longitude: 4.9041 }, // Amsterdam
        { userId: OWNER, latitude: 52.0907, longitude: 5.1214 }, // Utrecht
      ]);

      const result = await service.findPublicById(VIEWER, 'profile-123');

      expect(prisma.profile.findMany).toHaveBeenCalledWith({
        where: { userId: { in: [VIEWER, OWNER] } },
        select: { userId: true, latitude: true, longitude: true },
      });
      expect(result.distanceKm).toBe(35);
      const json = JSON.stringify(result);
      for (const key of ['latitude', 'longitude', 'lat', 'lng', '52.3676', '4.9041']) {
        expect(json).not.toContain(key);
      }
    });

    it('omits distanceKm when either position is unknown', async () => {
      prisma.profile.findFirst.mockResolvedValue(publicRow());
      prisma.profile.findMany.mockResolvedValue([
        { userId: VIEWER, latitude: null, longitude: null },
        { userId: OWNER, latitude: 52.0907, longitude: 5.1214 },
      ]);

      expect(await service.findPublicById(VIEWER, 'profile-123')).not.toHaveProperty('distanceKm');
    });

    it('has no distance for your own profile and runs no coordinate query', async () => {
      prisma.profile.findFirst.mockResolvedValue(publicRow({ userId: VIEWER }));

      const result = await service.findPublicById(VIEWER, 'profile-123');

      expect(prisma.profile.findMany).not.toHaveBeenCalled();
      expect(result).not.toHaveProperty('distanceKm');
    });

    it('loads no coordinates for a blocked or unavailable profile (uniform 404 first)', async () => {
      prisma.profile.findFirst.mockResolvedValue(publicRow());
      prisma.block.findFirst.mockResolvedValue({ id: 'b1' });

      await expect(service.findPublicById(VIEWER, 'profile-123')).rejects.toThrow(
        'Profile not found'
      );
      expect(prisma.profile.findMany).not.toHaveBeenCalled();
    });
  });
});
