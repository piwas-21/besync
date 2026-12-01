/**
 * Discover filters v2 (T-208): new filters, strict vs flexible, verified only, DTO parsing and
 * the feed ordering. Unit tests with a mocked Prisma and Vault.
 */

import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DiscoveryService } from './discovery.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { PassUndoService } from './pass-undo.service';
import { VaultService } from './vault.service';
import { NotificationsService } from '../../notifications/services/notifications.service';
import { DiscoveryFeedQueryDto, type DiscoveryFeedQuery } from '../dto/discovery-filters.dto';
import {
  buildFilterWhere,
  flexibleMisses,
  matchesPublicFilters,
  needsInMemoryCheck,
  resolveFeedFilters,
} from './discovery-filters';

// The viewer answered every field, so none of their filters is ignored (T-217 fairness rule)
const VIEWER = {
  latitude: 52.0,
  longitude: 5.0,
  heightCm: 175,
  datingMode: 'LONG_TERM',
  languages: ['nl'],
  kidsWants: 'WANTS',
  smoking: 'NEVER',
  interests: ['hiking'],
  educationLevel: 'BACHELORS',
  exercise: 'ACTIVE',
  drinking: 'SOCIALLY',
  kidsHas: 'NONE',
  lookingFor: ['kindness'],
  starSign: 'LEO',
  cannabis: 'NEVER',
};
const NOW = new Date(2026, 5, 15);

const resolve = (query: DiscoveryFeedQuery) => resolveFeedFilters(query, null, VIEWER);

describe('DiscoveryFeedQueryDto (T-208)', () => {
  const parse = (q: Record<string, unknown>) =>
    plainToInstance(DiscoveryFeedQueryDto, q, { enableImplicitConversion: true });
  const errorsFor = async (q: Record<string, unknown>) =>
    (await validate(parse(q), { whitelist: true, forbidNonWhitelisted: true })).map(
      (e) => e.property
    );

  it('parses the new filters', async () => {
    const q = {
      interests: 'hiking,cooking',
      minHeightCm: '160',
      maxHeightCm: '190',
      education: 'BACHELORS,MASTERS',
      exercise: 'ACTIVE',
      drinking: 'SOCIALLY',
      kids: 'NONE',
      lookingFor: 'kindness,humour',
      starSign: 'LEO',
      verifiedOnly: 'true',
      flexible: 'age,distance,interests',
    };
    expect(await errorsFor(q)).toEqual([]);
    expect(parse(q)).toMatchObject({
      interests: ['hiking', 'cooking'],
      minHeightCm: 160,
      maxHeightCm: 190,
      education: ['BACHELORS', 'MASTERS'],
      kids: ['NONE'],
      verifiedOnly: true,
      flexible: ['age', 'distance', 'interests'],
    });
  });

  it('rejects unknown values, a bad height range and unknown flexible keys', async () => {
    expect(await errorsFor({ interests: 'nope' })).toContain('interests');
    expect(await errorsFor({ starSign: 'DRAGON' })).toContain('starSign');
    expect(await errorsFor({ minHeightCm: '50' })).toContain('minHeightCm');
    expect(await errorsFor({ minHeightCm: '190', maxHeightCm: '170' })).toContain('maxHeightCm');
    expect(await errorsFor({ flexible: 'religion' })).toContain('flexible');
    expect(await errorsFor({ verifiedOnly: 'maybe' })).toContain('verifiedOnly');
  });

  it('does not accept religion or politics as query filters', async () => {
    expect(await errorsFor({ religion: 'MUSLIM' })).toContain('religion');
    expect(await errorsFor({ politics: 'LEFT' })).toContain('politics');
  });

  it('lets ANY switch a list off and flexible be emptied', async () => {
    expect(await errorsFor({ interests: 'ANY', flexible: 'ANY' })).toEqual([]);
    expect(await errorsFor({ interests: 'ANY,hiking' })).toContain('interests');
  });
});

describe('resolveFeedFilters (T-208)', () => {
  it('takes the new filters from the query', () => {
    const { filters } = resolve({
      interests: ['hiking'],
      education: ['MASTERS'],
      exercise: ['ACTIVE'],
      drinking: ['NEVER'],
      kids: ['NONE'],
      lookingFor: ['kindness'],
      starSign: ['LEO'],
      minHeightCm: 170,
      maxHeightCm: 190,
      verifiedOnly: true,
    });
    expect(filters).toMatchObject({
      interests: ['hiking'],
      education: ['MASTERS'],
      minHeightCm: 170,
      maxHeightCm: 190,
      verifiedOnly: true,
    });
    expect(filters.sources.interests).toBe('query');
    expect(filters.sources.minHeightCm).toBe('query');
    expect(filters.sources.verifiedOnly).toBe('query');
  });

  it('treats ANY as off and verifiedOnly false as off', () => {
    const { filters } = resolve({ interests: ['ANY'], verifiedOnly: false });
    expect(filters).toEqual({ sources: {} });
  });

  it('drops a contradicting height range', () => {
    const { filters } = resolve({ minHeightCm: 190, maxHeightCm: 170 });
    expect(filters.minHeightCm).toBeUndefined();
    expect(filters.maxHeightCm).toBeUndefined();
  });

  it('keeps only flexible keys that have an active filter, in canonical order', () => {
    const { filters } = resolve({
      minAge: 25,
      interests: ['hiking'],
      flexible: ['interests', 'height', 'distance', 'age', 'drinking'],
    });
    expect(filters.flexible).toEqual(['age', 'interests']);
  });

  it('lets the Vault-derived smoking filter be flexible and keeps Vault age', () => {
    const { filters } = resolveFeedFilters(
      { flexible: ['smoking', 'age'] },
      { lifestyle: { acceptSmokers: false }, physical: { minAge: 30 } } as never,
      VIEWER
    );
    expect(filters.sources.smoking).toBe('vault');
    expect(filters.flexible).toEqual(['age', 'smoking']);
  });

  it('does not count distance as flexible when the viewer has no position', () => {
    const { filters } = resolveFeedFilters(
      { maxDistanceKm: 20, flexible: ['distance'] },
      null,
      null
    );
    expect(filters.distanceUnavailable).toBe(true);
    expect(filters.flexible).toBeUndefined();
  });
});

describe('buildFilterWhere (T-208)', () => {
  it('builds strict clauses for the new filters', () => {
    const where = buildFilterWhere(
      resolve({
        interests: ['hiking'],
        education: ['MASTERS'],
        exercise: ['ACTIVE'],
        drinking: ['NEVER'],
        kids: ['NONE'],
        lookingFor: ['kindness'],
        starSign: ['LEO'],
        minHeightCm: 170,
        maxHeightCm: 190,
        verifiedOnly: true,
      }),
      VIEWER,
      NOW
    );
    expect(where).toEqual(
      expect.arrayContaining([
        {
          AND: [
            { NOT: { hiddenFields: { has: 'interests' } } },
            { interests: { hasSome: ['hiking'] } },
          ],
        },
        {
          AND: [
            { NOT: { hiddenFields: { has: 'educationLevel' } } },
            { educationLevel: { in: ['MASTERS'] } },
          ],
        },
        { AND: [{ NOT: { hiddenFields: { has: 'exercise' } } }, { exercise: { in: ['ACTIVE'] } }] },
        { AND: [{ NOT: { hiddenFields: { has: 'drinking' } } }, { drinking: { in: ['NEVER'] } }] },
        { AND: [{ NOT: { hiddenFields: { has: 'kidsHas' } } }, { kidsHas: { in: ['NONE'] } }] },
        {
          AND: [
            { NOT: { hiddenFields: { has: 'lookingFor' } } },
            { lookingFor: { hasSome: ['kindness'] } },
          ],
        },
        { AND: [{ NOT: { hiddenFields: { has: 'starSign' } } }, { starSign: { in: ['LEO'] } }] },
        {
          AND: [
            { NOT: { hiddenFields: { has: 'heightCm' } } },
            { heightCm: { gte: 170, lte: 190 } },
          ],
        },
        { user: { OR: [{ photoVerified: true }, { soulIdVerified: true }] } },
      ])
    );
  });

  it('leaves flexible filters out of the where', () => {
    const where = buildFilterWhere(
      resolve({
        minAge: 25,
        maxAge: 35,
        maxDistanceKm: 20,
        minHeightCm: 170,
        interests: ['hiking'],
        starSign: ['LEO'],
        flexible: ['age', 'distance', 'height', 'interests'],
      }),
      VIEWER,
      NOW
    );
    // only the strict star sign filter is left
    expect(where).toEqual([
      { AND: [{ NOT: { hiddenFields: { has: 'starSign' } } }, { starSign: { in: ['LEO'] } }] },
    ]);
  });
});

describe('matchesPublicFilters / flexibleMisses (T-208)', () => {
  const base = { dateOfBirth: new Date(1980, 0, 1), latitude: null, longitude: null };

  it('verified only needs the verified photo to still be the lead photo, or Soul ID', () => {
    const f = resolve({ verifiedOnly: true }).filters;
    const photos = [{ id: 'p1', isPrimary: true, order: 0, createdAt: new Date(2026, 0, 1) }];
    expect(
      matchesPublicFilters(
        { ...base, photos, user: { photoVerified: true, photoVerifiedPhotoId: 'p1' } },
        f,
        VIEWER
      )
    ).toBe(true);
    expect(
      matchesPublicFilters(
        { ...base, photos, user: { photoVerified: true, photoVerifiedPhotoId: 'old' } },
        f,
        VIEWER
      )
    ).toBe(false);
    expect(
      matchesPublicFilters({ ...base, photos, user: { soulIdVerified: true } }, f, VIEWER)
    ).toBe(true);
    expect(matchesPublicFilters({ ...base, photos, user: {} }, f, VIEWER)).toBe(false);
  });

  it('a flexible age no longer excludes, but counts as a miss', () => {
    const f = resolve({ minAge: 25, maxAge: 30, flexible: ['age'] }).filters;
    expect(matchesPublicFilters(base, f, VIEWER)).toBe(true);
    expect(flexibleMisses(base, f, VIEWER)).toBe(1);
    const inRange = { ...base, dateOfBirth: new Date(new Date().getFullYear() - 28, 0, 1) };
    expect(flexibleMisses(inRange, f, VIEWER)).toBe(0);
  });

  it('a strict age still excludes', () => {
    const f = resolve({ minAge: 25, maxAge: 30 }).filters;
    expect(matchesPublicFilters(base, f, VIEWER)).toBe(false);
  });

  it('flexible distance: a far or unknown position is a miss, not an exclusion', () => {
    const f = resolve({ maxDistanceKm: 10, flexible: ['distance'] }).filters;
    expect(matchesPublicFilters(base, f, VIEWER)).toBe(true);
    expect(flexibleMisses(base, f, VIEWER)).toBe(1);
    expect(flexibleMisses({ ...base, latitude: 52.0, longitude: 5.0 }, f, VIEWER)).toBe(0);
  });

  it('flexible height and list filters count misses; array columns match on one shared value', () => {
    const f = resolve({
      minHeightCm: 170,
      interests: ['hiking', 'yoga'],
      starSign: ['LEO'],
      flexible: ['height', 'interests', 'starSign'],
    }).filters;
    expect(flexibleMisses(base, f, VIEWER)).toBe(3);
    expect(
      flexibleMisses(
        { ...base, heightCm: 180, interests: ['yoga', 'tennis'], starSign: 'LEO' },
        f,
        VIEWER
      )
    ).toBe(0);
    expect(
      flexibleMisses({ ...base, heightCm: 160, interests: ['tennis'], starSign: 'LEO' }, f, VIEWER)
    ).toBe(2);
  });

  it('a flexible Vault smoking filter lets an unset smoking value count as a match', () => {
    const resolved = resolveFeedFilters(
      { flexible: ['smoking'] },
      { lifestyle: { acceptSmokers: false } } as never,
      VIEWER
    );
    expect(flexibleMisses(base, resolved.filters, VIEWER, resolved.smokingLenient)).toBe(0);
    expect(flexibleMisses(base, resolved.filters, VIEWER, false)).toBe(1);
  });

  it('needs the in-memory pass for verified only and for flexible filters', () => {
    expect(needsInMemoryCheck(resolve({ verifiedOnly: true }).filters)).toBe(true);
    expect(
      needsInMemoryCheck(resolve({ interests: ['hiking'], flexible: ['interests'] }).filters)
    ).toBe(true);
    expect(needsInMemoryCheck(resolve({ interests: ['hiking'] }).filters)).toBe(false);
  });
});

describe('DiscoveryService.getDiscoveryFeed flexible ordering (T-208)', () => {
  const mockPrisma = {
    profile: { findMany: jest.fn(), findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    like: { findMany: jest.fn() },
    block: { findMany: jest.fn() },
    report: { findMany: jest.fn() },
  };
  let service: DiscoveryService;

  const card = (id: string, over: Record<string, unknown> = {}) => ({
    userId: id,
    displayName: id,
    dateOfBirth: new Date(1995, 0, 1),
    gender: 'FEMALE',
    bio: null,
    datingMode: 'LONG_TERM',
    karmaScore: 100,
    gentlemanBadge: false,
    ladyBadge: false,
    photos: [],
    user: { id },
    latitude: null,
    longitude: null,
    interests: [],
    ...over,
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma.block.findMany.mockResolvedValue([]);
    mockPrisma.report.findMany.mockResolvedValue([]);
    mockPrisma.like.findMany.mockResolvedValue([]);
    mockPrisma.profile.findUnique.mockResolvedValue(VIEWER);
    mockPrisma.user.findUnique.mockResolvedValue({ timezone: null });
    const module = await Test.createTestingModule({
      providers: [
        DiscoveryService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: {} },
        { provide: PassUndoService, useValue: {} },
        { provide: VaultService, useValue: { getVault: jest.fn().mockResolvedValue(null) } },
      ],
    }).compile();
    service = module.get(DiscoveryService);
  });

  it('ranks flexible matches first, keeps non-matches, and echoes the flexible keys', async () => {
    mockPrisma.profile.findMany.mockResolvedValue([
      card('miss-1'),
      card('hit-1', { interests: ['hiking'] }),
      card('miss-2'),
      card('hit-2', { interests: ['hiking', 'yoga'] }),
    ]);
    const res = await service.getDiscoveryFeed('me', false, {
      interests: ['hiking'],
      flexible: ['interests'],
    });
    expect(res.profiles.map((p) => p.id)).toEqual(['hit-1', 'hit-2', 'miss-1', 'miss-2']);
    expect(res.filters.flexible).toEqual(['interests']);
    // the flexible interests filter is not a database exclusion
    expect(JSON.stringify(mockPrisma.profile.findMany.mock.calls[0][0].where)).not.toContain(
      'hasSome'
    );
  });

  it('a strict list filter goes to the database', async () => {
    mockPrisma.profile.findMany.mockResolvedValue([]);
    await service.getDiscoveryFeed('me', false, { interests: ['hiking'] });
    expect(mockPrisma.profile.findMany.mock.calls[0][0].where.AND).toEqual([
      {
        AND: [
          { NOT: { hiddenFields: { has: 'interests' } } },
          { interests: { hasSome: ['hiking'] } },
        ],
      },
    ]);
  });

  it('keeps scanning batches while full matches are missing, then fills with the rest', async () => {
    const batch = (prefix: string) => Array.from({ length: 30 }, (_, i) => card(`${prefix}${i}`));
    mockPrisma.profile.findMany
      .mockResolvedValueOnce(batch('a'))
      .mockResolvedValueOnce([card('late-hit', { interests: ['hiking'] }), ...batch('b').slice(1)])
      .mockResolvedValueOnce([]);
    const res = await service.getDiscoveryFeed('me', false, {
      interests: ['hiking'],
      flexible: ['interests'],
    });
    expect(mockPrisma.profile.findMany).toHaveBeenCalledTimes(3);
    expect(res.profiles).toHaveLength(10);
    expect(res.profiles[0]?.id).toBe('late-hit');
  });
});
