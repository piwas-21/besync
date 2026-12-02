/**
 * Discovery v3 service behaviour (T-217): mutual dealbreakers in the feed, run-out widening, the
 * count (exclusions, rounding, advice, cost), saved settings and the rate limits.
 */

import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { DiscoveryService } from './discovery.service';
import { DiscoveryCountService } from './discovery-count.service';
import { DiscoveryFilterSettingsService } from './discovery-filter-settings.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { PassUndoService } from './pass-undo.service';
import { VaultMigrationService } from './vault-migration.service';
import { NotificationsService } from '../../notifications/services/notifications.service';
import { PREMIUM_FILTER_KEYS } from '../config/filter-tiers';
import { DiscoveryController } from '../controllers/discovery.controller';

const mockPrisma = {
  profile: { findMany: jest.fn(), findUnique: jest.fn() },
  user: { findUnique: jest.fn() },
  like: { findMany: jest.fn() },
  block: { findMany: jest.fn() },
  report: { findMany: jest.fn() },
  discoveryFilterSettings: { findUnique: jest.fn(), upsert: jest.fn(), deleteMany: jest.fn() },
  $transaction: jest.fn(),
};

const VIEWER = {
  dateOfBirth: new Date(1994, 0, 1),
  latitude: 52.0,
  longitude: 5.0,
  smoking: null,
  heightCm: 165,
  languages: ['nl'],
  photos: [],
  user: { photoVerified: false },
};

function card(id: string, over: Record<string, unknown> = {}, theirs?: unknown) {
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
    // Premium owners, so a stored dealbreaker on any key counts (the tier rule: T-228 specs)
    user: {
      id,
      discoveryFilters: theirs ?? null,
      subscriptionTier: 'PREMIUM',
      subscriptionExpires: new Date(2030, 0, 1),
    },
    latitude: 52.0,
    longitude: 5.0,
    // answered and shown, so the dealbreakers they store are still theirs (T-217)
    heightCm: 180,
    smoking: 'NEVER',
    languages: ['nl'],
    cannabis: 'NEVER',
    hiddenFields: [],
    ...over,
  };
}

describe('Discovery v3 (T-217)', () => {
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

  afterEach(() => jest.useRealTimers());

  describe('feed: mutual dealbreakers', () => {
    it('hides a person whose dealbreaker the viewer does not meet, keeps the others', async () => {
      const wantsNonSmokers = {
        dealbreakers: ['smoking'],
        filters: { smoking: ['NEVER'] },
      };
      mockPrisma.profile.findMany.mockResolvedValue([
        card('picky', {}, wantsNonSmokers), // viewer left smoking empty: excluded
        card('easy'),
        card('tall', {}, { dealbreakers: ['height'], filters: { minHeightCm: 180 } }), // viewer 165
        card('softOnly', {}, { dealbreakers: [], filters: { smoking: ['NEVER'] } }),
      ]);
      const result = await discovery.getDiscoveryFeed('me', false, {});
      expect(result.profiles.map((p) => p.id)).toEqual(['easy', 'softOnly']);
    });

    it('applies both directions: my dealbreaker in the where, theirs in memory', async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({ ...VIEWER, smoking: 'NEVER' });
      mockPrisma.profile.findMany.mockResolvedValue([
        card(
          'ok',
          { smoking: 'NEVER' },
          { dealbreakers: ['languages'], filters: { languages: ['nl'] } }
        ),
        card(
          'no',
          { smoking: 'NEVER' },
          { dealbreakers: ['languages'], filters: { languages: ['de'] } }
        ),
      ]);
      const result = await discovery.getDiscoveryFeed('me', true, {
        smoking: ['NEVER'],
        dealbreakers: ['smoking'],
      });
      const where = mockPrisma.profile.findMany.mock.calls[0][0];
      expect(JSON.stringify(where.where.AND)).toContain('"smoking":{"in":["NEVER"]}');
      expect(result.profiles.map((p) => p.id)).toEqual(['ok']);
    });

    it('ignores a filter on a field the viewer never answered (fairness)', async () => {
      // VIEWER left smoking empty
      const r = await discovery.getDiscoveryFeed('me', false, {
        smoking: ['NEVER'],
        dealbreakers: ['smoking'],
      });
      expect(mockPrisma.profile.findMany.mock.calls[0][0].where.AND).toBeUndefined();
      expect(r.filters.smoking).toBeUndefined();
    });

    it('a viewer without a profile row fails every dealbreaker of others', async () => {
      mockPrisma.profile.findUnique.mockResolvedValue(null);
      mockPrisma.profile.findMany.mockResolvedValue([
        card('picky', {}, { dealbreakers: ['languages'], filters: { languages: ['nl'] } }),
        card('open'),
      ]);
      const r = await discovery.getDiscoveryFeed('me', false, {});
      expect(r.profiles.map((p) => p.id)).toEqual(['open']);
    });

    it('reads the other persons stored settings with the candidates', async () => {
      await discovery.getDiscoveryFeed('me', false, {});
      const select = mockPrisma.profile.findMany.mock.calls[0][0].select;
      expect(select.user.select.discoveryFilters).toEqual({
        select: { filters: true, dealbreakers: true },
      });
    });
  });

  describe('feed: show others if I run out', () => {
    const rows = () => [
      card('inside', { dateOfBirth: new Date(1995, 0, 1) }), // 31
      card('near', { dateOfBirth: new Date(1993, 0, 1) }), // 33
      card('far', { dateOfBirth: new Date(1980, 0, 1) }), // 46
      card(
        'blocked-by-them',
        { dateOfBirth: new Date(1993, 0, 1) },
        {
          dealbreakers: ['height'],
          filters: { minHeightCm: 190 },
        }
      ),
    ];

    it('without it only the strict set is shown', async () => {
      mockPrisma.profile.findMany.mockResolvedValue(rows());
      const r = await discovery.getDiscoveryFeed('me', false, { minAge: 30, maxAge: 32 });
      expect(r.profiles.map((p) => p.id)).toEqual(['inside']);
      expect(r.filters.widened).toBeUndefined();
    });

    it('with it widens age by 3 years after the strict ones, never past a dealbreaker', async () => {
      mockPrisma.profile.findMany.mockResolvedValue(rows());
      const r = await discovery.getDiscoveryFeed('me', false, {
        minAge: 30,
        maxAge: 32,
        runOut: true,
      });
      expect(r.profiles.map((p) => p.id)).toEqual(['inside', 'near']);
      expect(r.filters.widened).toBe(true);
      expect(r.filters.minAge).toBe(30); // the echo is the person's own filter
    });

    it('does not widen when a page is already full', async () => {
      const full = Array.from({ length: 10 }, (_, i) => card(`p${i}`));
      mockPrisma.profile.findMany.mockResolvedValue(full);
      await discovery.getDiscoveryFeed('me', false, { minAge: 25, maxAge: 40, runOut: true });
      expect(mockPrisma.profile.findMany).toHaveBeenCalledTimes(1);
    });
  });

  describe('count', () => {
    it('rounds up to 5 and respects blocks, reports, likes and pauses', async () => {
      mockPrisma.block.findMany.mockResolvedValue([{ blockerUserId: 'me', blockedUserId: 'b1' }]);
      mockPrisma.report.findMany.mockResolvedValue([{ reportedId: 'r1' }]);
      mockPrisma.like.findMany.mockResolvedValue([{ toUserId: 'l1' }]);
      mockPrisma.profile.findMany.mockResolvedValue(
        Array.from({ length: 7 }, (_, i) => card(`p${i}`))
      );
      const result = await count.count('me', {}, true);
      expect(result).toEqual({ count: 10, capped: false });
      const { where } = mockPrisma.profile.findMany.mock.calls[0][0];
      expect(where.userId.notIn).toEqual(expect.arrayContaining(['me', 'b1', 'r1', 'l1']));
      expect(where.user).toMatchObject({ profilePausedAt: null, accountStatus: 'ACTIVE' });
    });

    it('never counts someone who hid cannabis for a cannabis dealbreaker, and reads the viewer hidden fields', async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({
        ...VIEWER,
        cannabis: 'NEVER',
        hiddenFields: [],
      });
      mockPrisma.profile.findMany.mockResolvedValue(
        Array.from({ length: 7 }, (_, i) => card(`p${i}`))
      );
      await count.count('me', { cannabis: ['NEVER'], dealbreakers: ['cannabis'] }, true);
      const call = mockPrisma.profile.findMany.mock.calls[0][0];
      expect(JSON.stringify(call.where.AND)).toContain('"NOT":{"hiddenFields":{"has":"cannabis"}}');
      expect(call.select.hiddenFields).toBe(true);
      expect(mockPrisma.profile.findUnique.mock.calls[0][0].select.hiddenFields).toBe(true);
    });

    it('a viewer who hid cannabis does not count for someone with a cannabis dealbreaker', async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({
        ...VIEWER,
        cannabis: 'NEVER',
        hiddenFields: ['cannabis'],
      });
      mockPrisma.profile.findMany.mockResolvedValue([
        ...Array.from({ length: 5 }, (_, i) => card(`ok${i}`)),
        card('strict', {}, { dealbreakers: ['cannabis'], filters: { cannabis: ['NEVER'] } }),
      ]);
      expect((await count.count('me', {}, true)).count).toBe(5);
      mockPrisma.profile.findUnique.mockResolvedValue({
        ...VIEWER,
        cannabis: 'NEVER',
        hiddenFields: [],
      });
      expect((await count.count('me', {}, true)).count).toBe(10); // 6 people, rounded up
    });

    it('puts 0 to 4 people in one bucket, so 0 and 1 cannot be told apart', async () => {
      for (const n of [0, 1, 4]) {
        mockPrisma.profile.findMany.mockResolvedValue(
          Array.from({ length: n }, (_, i) => card(`p${i}`))
        );
        expect(await count.count('me', {}, true)).toEqual({
          count: null,
          few: true,
          capped: false,
        });
      }
    });

    it('caps at 50 and does not count people whose dealbreaker the viewer fails', async () => {
      const many = Array.from({ length: 70 }, (_, i) => card(`p${i}`));
      mockPrisma.profile.findMany.mockResolvedValue(many);
      expect(await count.count('me', {}, true)).toEqual({ count: 50, capped: true });

      mockPrisma.profile.findMany.mockResolvedValue([
        ...Array.from({ length: 5 }, (_, i) => card(`ok${i}`)),
        card('x', {}, { dealbreakers: ['height'], filters: { minHeightCm: 190 } }),
      ]);
      expect((await count.count('me', {}, true)).count).toBe(5);
    });

    it('names the dealbreaker whose removal adds the most people when the count is low', async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({ ...VIEWER, smoking: 'NEVER' });
      const everyone = Array.from({ length: 80 }, (_, i) => card(`p${i}`));
      const few = Array.from({ length: 8 }, (_, i) => card(`f${i}`));
      mockPrisma.profile.findMany.mockImplementation(
        async (args: { where: unknown; take: number; skip: number }) =>
          (JSON.stringify(args.where).includes('heightCm') ? few : everyone).slice(
            args.skip,
            args.skip + args.take
          )
      );
      const result = await count.count(
        'me',
        {
          minHeightCm: 190,
          smoking: ['NEVER'],
          dealbreakers: ['height', 'smoking'],
        },
        true
      );
      expect(result).toEqual({
        count: 10,
        capped: false,
        advice: { key: 'height', adds: 70, atLeast: false },
      });
      // 1 base count + at most 3 extra, small scans (3 batches of 50)
      expect(mockPrisma.profile.findMany.mock.calls.length).toBeLessThanOrEqual(5);
      const advice = mockPrisma.profile.findMany.mock.calls.slice(1).map((c) => c[0].take);
      expect(advice.every((t: number) => t === 50)).toBe(true);
    });

    it('gives no advice when the base is "few", or when the gain is under 5', async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({ ...VIEWER, smoking: 'NEVER' });
      mockPrisma.profile.findMany.mockResolvedValue([]);
      const few = await count.count('me', { smoking: ['NEVER'], dealbreakers: ['smoking'] }, true);
      expect(few).toEqual({ count: null, few: true, capped: false });
      expect(mockPrisma.profile.findMany).toHaveBeenCalledTimes(1);

      const base = Array.from({ length: 8 }, (_, i) => card(`f${i}`));
      const slightly = Array.from({ length: 14 }, (_, i) => card(`g${i}`));
      mockPrisma.profile.findMany.mockImplementation(async (args: { where: unknown }) =>
        JSON.stringify(args.where).includes('smoking') ? base : slightly
      );
      const r = await count.count('me', { smoking: ['NEVER'], dealbreakers: ['smoking'] }, true);
      expect(r).toEqual({
        count: 10,
        capped: false,
        advice: { key: 'smoking', adds: 5, atLeast: false },
      });
      mockPrisma.profile.findMany.mockImplementation(async (args: { where: unknown }) =>
        JSON.stringify(args.where).includes('smoking') ? base : [...base, card('one')]
      );
      const small = await count.count(
        'me',
        { smoking: ['NEVER'], dealbreakers: ['smoking'] },
        true
      );
      expect(small.advice).toBeUndefined();
    });

    it('runs no advice counts when the count is not low', async () => {
      mockPrisma.profile.findMany.mockResolvedValue(
        Array.from({ length: 30 }, (_, i) => card(`p${i}`))
      );
      const r = await count.count('me', { smoking: ['NEVER'], dealbreakers: ['smoking'] }, true);
      expect(r.advice).toBeUndefined();
      expect(mockPrisma.profile.findMany).toHaveBeenCalledTimes(1);
    });

    it('counts the widened set when run-out is on and the strict set is small', async () => {
      mockPrisma.profile.findMany.mockResolvedValue([
        ...Array.from({ length: 5 }, (_, i) =>
          card(`in${i}`, { dateOfBirth: new Date(1995, 0, 1) })
        ),
        ...Array.from({ length: 3 }, (_, i) =>
          card(`near${i}`, { dateOfBirth: new Date(1993, 0, 1) })
        ),
      ]);
      const strict = await count.count('me', { minAge: 30, maxAge: 32 }, true);
      const wide = await count.count('me', { minAge: 30, maxAge: 32, runOut: true }, true);
      expect(strict.count).toBe(5);
      expect(wide.count).toBe(10); // 8 people, rounded up
    });
  });

  describe('saved settings', () => {
    let settings: DiscoveryFilterSettingsService;
    const migration = {
      ensureMigrated: jest.fn().mockResolvedValue(undefined),
      noticePending: jest.fn().mockResolvedValue(false),
    };
    beforeEach(() => {
      migration.ensureMigrated.mockResolvedValue(undefined);
      migration.noticePending.mockResolvedValue(false);
      mockPrisma.$transaction.mockImplementation((work: (db: unknown) => unknown) =>
        work(mockPrisma)
      );
      settings = new DiscoveryFilterSettingsService(mockPrisma as never, migration as never);
    });

    it('returns defaults when nothing is saved', async () => {
      mockPrisma.discoveryFilterSettings.findUnique.mockResolvedValue(null);
      expect(await settings.get('me', true)).toEqual({
        filters: {},
        dealbreakers: [],
        runOut: false,
        updatedAt: null,
        migratedFromVault: false,
        premiumKeys: [...PREMIUM_FILTER_KEYS],
        premium: true,
        paused: [],
      });
    });

    it('upserts the validated body for the signed-in user only', async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({ ...VIEWER, smoking: 'NEVER' });
      const at = new Date();
      mockPrisma.discoveryFilterSettings.upsert.mockResolvedValue({ updatedAt: at });
      const saved = await settings.save(
        'me',
        { smoking: ['NEVER'], dealbreakers: ['smoking'], runOut: true },
        true
      );
      expect(mockPrisma.discoveryFilterSettings.upsert).toHaveBeenCalledWith({
        where: { userId: 'me' },
        create: expect.objectContaining({ userId: 'me', dealbreakers: ['smoking'], runOut: true }),
        update: expect.objectContaining({ dealbreakers: ['smoking'], runOut: true }),
      });
      expect(saved).toMatchObject({ dealbreakers: ['smoking'], runOut: true, updatedAt: at });
    });

    it('stores nothing for a field the person never answered, nor a dealbreaker on it', async () => {
      mockPrisma.discoveryFilterSettings.upsert.mockResolvedValue({ updatedAt: new Date() });
      const saved = await settings.save(
        'me',
        {
          smoking: ['NEVER'], // VIEWER left smoking empty
          languages: ['nl'],
          dealbreakers: ['smoking', 'languages'],
        },
        true
      );
      expect(saved.filters).toEqual({ languages: ['nl'] });
      expect(saved.dealbreakers).toEqual(['languages']);
    });

    it('reset deletes the row', async () => {
      await settings.reset('me', true);
      expect(mockPrisma.discoveryFilterSettings.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'me' },
      });
    });
  });

  it('ignores a stored dealbreaker whose owner left the field empty or hid it', async () => {
    const wants = {
      dealbreakers: ['languages', 'smoking'],
      filters: { languages: ['de'], smoking: ['REGULARLY'] },
    };
    mockPrisma.profile.findMany.mockResolvedValue([
      card('stands-behind', {}, wants), // answered and shown: the viewer (nl, no smoking answer) fails it
      card('left-empty', { languages: [], smoking: null }, wants),
      card('hid-both', { hiddenFields: ['languages', 'smoking'] }, wants),
    ]);
    const r = await discovery.getDiscoveryFeed('me', false, {});
    expect(r.profiles.map((p) => p.id)).toEqual(['left-empty', 'hid-both']);
  });

  it('rate limits the count and the settings save per user', () => {
    expect(
      Reflect.getMetadata('user-rate-limit', DiscoveryController.prototype.countFilters)
    ).toMatchObject({ name: 'discovery-filter-count', limit: 30 });
    expect(
      Reflect.getMetadata('user-rate-limit', DiscoveryController.prototype.saveFilterSettings)
    ).toMatchObject({ limit: 30 });
  });
});
