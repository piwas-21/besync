/**
 * Premium filter tiers on the feed, the count, its advice and the mutual check (T-228,
 * AC-S2, AC-S4, AC-S6). A free caller can never filter on a Premium key, whether the value comes
 * in as a query parameter or not; an empty Premium list behaves exactly as before T-228.
 */

import { Test } from '@nestjs/testing';
import { DiscoveryService } from './discovery.service';
import { DiscoveryCountService } from './discovery-count.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { PassUndoService } from './pass-undo.service';
import { VaultMigrationService } from './vault-migration.service';
import { NotificationsService } from '../../notifications/services/notifications.service';
import { meetsTheirDealbreakers } from './mutual-dealbreakers';
import { PREMIUM_FILTER_KEYS } from '../config/filter-tiers';
import type { DiscoveryFeedQuery } from '../dto/discovery-filters.dto';

// The list under test: null = the real config, [] = the owner's "everything free" veto path
const mockTiers: { keys: readonly string[] | null } = { keys: null };
jest.mock('../config/filter-tiers', () => {
  const actual =
    jest.requireActual<typeof import('../config/filter-tiers')>('../config/filter-tiers');
  return {
    ...actual,
    gateQuery: (...[query, isPremium, list]: Parameters<typeof actual.gateQuery>) =>
      actual.gateQuery(
        query,
        isPremium,
        list ?? (mockTiers.keys as typeof actual.PREMIUM_FILTER_KEYS | null) ?? undefined
      ),
  };
});

const mockPrisma = {
  profile: { findMany: jest.fn(), findUnique: jest.fn() },
  user: { findUnique: jest.fn() },
  like: { findMany: jest.fn() },
  block: { findMany: jest.fn() },
  report: { findMany: jest.fn() },
  discoveryFilterSettings: { findUnique: jest.fn() },
};

// The viewer answered every field, so none of their filters is dropped by the fairness rule
const VIEWER = {
  dateOfBirth: new Date(1994, 0, 1),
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
  hiddenFields: [],
  photos: [],
  user: { photoVerified: false },
};

const FUTURE = new Date(2027, 0, 1);
const PAST = new Date(2026, 0, 1);

function card(id: string, over: Record<string, unknown> = {}, owner: Record<string, unknown> = {}) {
  return {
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
    user: { id, discoveryFilters: null, ...owner },
    latitude: 52.0,
    longitude: 5.0,
    heightCm: 180,
    smoking: 'NEVER',
    languages: ['nl'],
    cannabis: 'NEVER',
    hiddenFields: [],
    ...over,
  };
}

const whereOf = (call: number) =>
  JSON.stringify(mockPrisma.profile.findMany.mock.calls[call][0].where);
const everyWhere = () =>
  mockPrisma.profile.findMany.mock.calls.map((c: [{ where: unknown }]) =>
    JSON.stringify(c[0].where)
  );

describe('Premium filter tiers on the feed and the count (T-228)', () => {
  let discovery: DiscoveryService;
  let count: DiscoveryCountService;

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.useFakeTimers().setSystemTime(new Date(2026, 5, 15));
    mockPrisma.block.findMany.mockResolvedValue([]);
    mockPrisma.report.findMany.mockResolvedValue([]);
    mockPrisma.like.findMany.mockResolvedValue([]);
    mockPrisma.profile.findUnique.mockResolvedValue(VIEWER);
    mockPrisma.user.findUnique.mockResolvedValue({ timezone: null });
    mockPrisma.profile.findMany.mockResolvedValue([]);

    const module = await Test.createTestingModule({
      providers: [
        DiscoveryService,
        DiscoveryCountService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: { notifyNewMatch: jest.fn() } },
        { provide: PassUndoService, useValue: { record: jest.fn(), clear: jest.fn() } },
        { provide: VaultMigrationService, useValue: { ensureMigrated: jest.fn() } },
      ],
    }).compile();
    discovery = module.get(DiscoveryService);
    count = module.get(DiscoveryCountService);
  });

  afterEach(() => {
    jest.useRealTimers();
    mockTiers.keys = null;
  });

  const everyPremiumValue: DiscoveryFeedQuery = {
    minHeightCm: 180,
    maxHeightCm: 200,
    lookingFor: ['kindness'],
    education: ['BACHELORS'],
    exercise: ['ACTIVE'],
    drinking: ['SOCIALLY'],
    smoking: ['NEVER'],
    cannabis: ['NEVER'],
    starSign: ['LEO'],
    interests: ['hiking'],
  };

  describe('feed (AC-S2)', () => {
    it('a free caller cannot apply any Premium filter via query params', async () => {
      const r = await discovery.getDiscoveryFeed('me', false, {
        ...everyPremiumValue,
        languages: ['nl'],
      });
      const where = whereOf(0);
      for (const column of [
        'heightCm',
        'lookingFor',
        'educationLevel',
        'exercise',
        'drinking',
        'smoking',
        'cannabis',
        'starSign',
        'interests',
      ]) {
        expect(where).not.toContain(column);
      }
      expect(where).toContain('languages'); // free filters still work
      expect(r.filters.paused).toEqual([...PREMIUM_FILTER_KEYS]);
      expect(r.filters.smoking).toBeUndefined();
      expect(r.filters.minHeightCm).toBeUndefined();
      expect(r.filters.languages).toEqual(['nl']);
    });

    it('a Premium caller still gets every Premium filter and no `paused`', async () => {
      const r = await discovery.getDiscoveryFeed('me', true, everyPremiumValue);
      expect(whereOf(0)).toContain('smoking');
      expect(whereOf(0)).toContain('heightCm');
      expect(r.filters.paused).toBeUndefined();
      expect(r.filters.smoking).toEqual(['NEVER']);
    });

    it('omits `paused` for a free caller who asked for no Premium filter', async () => {
      const r = await discovery.getDiscoveryFeed('me', false, { languages: ['nl'] });
      expect(r.filters.paused).toBeUndefined();
    });

    it('a free caller dealbreaker on a Premium key is ignored: it excludes nobody', async () => {
      mockPrisma.profile.findMany.mockResolvedValue([card('smoker', { smoking: 'REGULARLY' })]);
      const r = await discovery.getDiscoveryFeed('me', false, {
        smoking: ['NEVER'],
        dealbreakers: ['smoking'],
      });
      expect(r.profiles.map((p) => p.id)).toEqual(['smoker']);
      expect(r.filters.dealbreakers).toBeUndefined();
      expect(r.filters.flexible).toBeUndefined();
      expect(r.filters.paused).toEqual(['smoking']);
    });

    it('keeps a free dealbreaker strict next to a paused Premium one', async () => {
      mockPrisma.profile.findMany.mockResolvedValue([
        card('other-lang', { languages: ['fr'] }),
        card('same-lang'),
      ]);
      const r = await discovery.getDiscoveryFeed('me', false, {
        smoking: ['NEVER'],
        languages: ['nl'],
        dealbreakers: ['smoking', 'languages'],
      });
      expect(r.filters.dealbreakers).toEqual(['languages']);
      expect(r.filters.paused).toEqual(['smoking']);
    });

    it('never reads the viewer saved settings row: the query is all there is', async () => {
      await discovery.getDiscoveryFeed('me', false, {});
      await count.count('me', {}, false);
      expect(mockPrisma.discoveryFilterSettings.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('count and advice (AC-S2)', () => {
    it('a free caller count ignores Premium values and names them as paused', async () => {
      const r = await count.count('me', { ...everyPremiumValue, dealbreakers: ['smoking'] }, false);
      expect(r.paused).toEqual([...PREMIUM_FILTER_KEYS]);
      for (const where of everyWhere()) {
        expect(where).not.toContain('smoking');
        expect(where).not.toContain('heightCm');
      }
    });

    it('a Premium caller count applies them and reports no paused', async () => {
      const r = await count.count('me', { smoking: ['NEVER'] }, true);
      expect(r.paused).toBeUndefined();
      expect(whereOf(0)).toContain('smoking');
    });

    it('advice never names a Premium key for a free caller', async () => {
      const base = Array.from({ length: 8 }, (_, i) => card(`b${i}`));
      const wide = Array.from({ length: 30 }, (_, i) => card(`w${i}`));
      // Only a request still holding the kids filter returns the small set
      mockPrisma.profile.findMany.mockImplementation(async (args: { where: unknown }) =>
        JSON.stringify(args.where).includes('kidsHas') ? base : wide
      );
      const r = await count.count(
        'me',
        { smoking: ['NEVER'], kids: ['NONE'], dealbreakers: ['smoking', 'kids'] },
        false
      );
      expect(r.paused).toEqual(['smoking']);
      expect(r.advice?.key).toBe('kids');
      for (const where of everyWhere()) expect(where).not.toContain('smoking');
    });

    it('for a Premium caller the same advice may name the Premium key', async () => {
      const base = Array.from({ length: 8 }, (_, i) => card(`b${i}`));
      const wide = Array.from({ length: 30 }, (_, i) => card(`w${i}`));
      mockPrisma.profile.findMany.mockImplementation(async (args: { where: unknown }) =>
        JSON.stringify(args.where).includes('smoking') ? base : wide
      );
      const r = await count.count('me', { smoking: ['NEVER'], dealbreakers: ['smoking'] }, true);
      expect(r.advice?.key).toBe('smoking');
    });
  });

  describe('mutual dealbreakers (AC-S4)', () => {
    const theirs = { dealbreakers: ['smoking'], filters: { smoking: ['NEVER'] } };
    const smokerViewer = { ...VIEWER, smoking: 'REGULARLY' };
    const feedFor = async (owner: Record<string, unknown>) => {
      mockPrisma.profile.findUnique.mockResolvedValue(smokerViewer);
      mockPrisma.profile.findMany.mockResolvedValue([
        card('owner', {}, { discoveryFilters: theirs, ...owner }),
      ]);
      return (await discovery.getDiscoveryFeed('me', false, {})).profiles.map((p) => p.id);
    };

    it('applies the Premium dealbreaker of a Premium owner', async () => {
      expect(await feedFor({ subscriptionTier: 'PREMIUM', subscriptionExpires: FUTURE })).toEqual(
        []
      );
    });

    it('ignores it for a free owner', async () => {
      expect(await feedFor({ subscriptionTier: 'FREE', subscriptionExpires: null })).toEqual([
        'owner',
      ]);
    });

    it('ignores it for an owner whose Premium has lapsed (the values stay stored)', async () => {
      expect(await feedFor({ subscriptionTier: 'PREMIUM', subscriptionExpires: PAST })).toEqual([
        'owner',
      ]);
    });

    it('a free owner dealbreaker on a free key still counts', async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({ ...VIEWER, languages: ['fr'] });
      mockPrisma.profile.findMany.mockResolvedValue([
        card(
          'owner',
          {},
          { discoveryFilters: { dealbreakers: ['languages'], filters: { languages: ['nl'] } } }
        ),
      ]);
      const r = await discovery.getDiscoveryFeed('me', false, {});
      expect(r.profiles).toEqual([]);
    });

    it('meetsTheirDealbreakers needs ownerPremium to apply a Premium key', () => {
      const viewer = { ...VIEWER, smoking: 'REGULARLY' };
      expect(meetsTheirDealbreakers(viewer, theirs, undefined, { ownerPremium: true })).toBe(false);
      expect(meetsTheirDealbreakers(viewer, theirs, undefined, { ownerPremium: false })).toBe(true);
    });
  });

  describe('an empty Premium list is exactly the old behaviour (AC-S6)', () => {
    it('feed: a free caller filters on Premium keys as before, nothing paused', async () => {
      mockTiers.keys = [];
      const r = await discovery.getDiscoveryFeed('me', false, everyPremiumValue);
      expect(whereOf(0)).toContain('smoking');
      expect(whereOf(0)).toContain('heightCm');
      expect(r.filters.paused).toBeUndefined();
    });

    it('count: a free caller counts with Premium keys as before, nothing paused', async () => {
      mockTiers.keys = [];
      const r = await count.count('me', { smoking: ['NEVER'], dealbreakers: ['smoking'] }, false);
      expect(r.paused).toBeUndefined();
      expect(whereOf(0)).toContain('smoking');
    });
  });
});
