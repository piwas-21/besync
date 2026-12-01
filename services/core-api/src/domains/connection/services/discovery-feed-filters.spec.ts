/**
 * Discovery feed with filters (T-118): query + Vault merge, Prisma where, exact public distance,
 * response `filters`. Unit tests with a mocked Prisma and Vault.
 */

import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DiscoveryService } from './discovery.service';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { PassUndoService } from './pass-undo.service';
import { VaultService } from './vault.service';
import { NotificationsService } from '../../notifications/services/notifications.service';
import type { DiscoveryFeedQuery } from '../dto/discovery-filters.dto';

const mockPrisma = {
  profile: { findMany: jest.fn(), findUnique: jest.fn() },
  user: { findUnique: jest.fn() },
  like: { findMany: jest.fn() },
  block: { findMany: jest.fn() },
  report: { findMany: jest.fn() },
};
const mockVault = { getVault: jest.fn() };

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

function card(id: string, over: Record<string, unknown> = {}) {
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
    user: { id },
    latitude: null,
    longitude: null,
    ...over,
  };
}

describe('DiscoveryService.getDiscoveryFeed filters (T-118)', () => {
  let service: DiscoveryService;
  const feed = (query?: DiscoveryFeedQuery, isPremium = false) =>
    service.getDiscoveryFeed('me', isPremium, query);
  const lastWhere = () => mockPrisma.profile.findMany.mock.calls.at(-1)[0];

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrisma.block.findMany.mockResolvedValue([]);
    mockPrisma.report.findMany.mockResolvedValue([]);
    mockPrisma.like.findMany.mockResolvedValue([]);
    mockPrisma.profile.findUnique.mockResolvedValue(VIEWER);
    mockPrisma.user.findUnique.mockResolvedValue({ timezone: null });
    mockPrisma.profile.findMany.mockResolvedValue([]);
    mockVault.getVault.mockResolvedValue(null);

    const module = await Test.createTestingModule({
      providers: [
        DiscoveryService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: NotificationsService, useValue: { notifyNewMatch: jest.fn() } },
        { provide: PassUndoService, useValue: { record: jest.fn(), clear: jest.fn() } },
        { provide: VaultService, useValue: mockVault },
      ],
    }).compile();
    service = module.get(DiscoveryService);
  });

  it('without filters: unchanged query (no AND, take 10) and empty `filters`', async () => {
    const result = await feed();

    expect(lastWhere().where.AND).toBeUndefined();
    expect(lastWhere().take).toBe(10);
    expect(result.filters).toEqual({ sources: {} });
  });

  describe('each filter alone', () => {
    it('intentions -> datingMode in', async () => {
      await feed({ intentions: ['LONG_TERM', 'CASUAL'] });
      expect(lastWhere().where.AND).toEqual([{ datingMode: { in: ['LONG_TERM', 'CASUAL'] } }]);
    });

    it('languages -> hasSome (shares at least one)', async () => {
      await feed({ languages: ['nl', 'en'] });
      expect(lastWhere().where.AND).toEqual([
        {
          AND: [
            { NOT: { hiddenFields: { has: 'languages' } } },
            { languages: { hasSome: ['nl', 'en'] } },
          ],
        },
      ]);
    });

    it('familyPlans -> kidsWants in (strict: unset is excluded by the IN)', async () => {
      await feed({ familyPlans: ['WANTS'] });
      expect(lastWhere().where.AND).toEqual([
        {
          AND: [{ NOT: { hiddenFields: { has: 'kidsWants' } } }, { kidsWants: { in: ['WANTS'] } }],
        },
      ]);
    });

    it('smoking from a param is strict (no OR null)', async () => {
      await feed({ smoking: ['NEVER'] });
      expect(lastWhere().where.AND).toEqual([
        { AND: [{ NOT: { hiddenFields: { has: 'smoking' } } }, { smoking: { in: ['NEVER'] } }] },
      ]);
    });

    it('age -> dateOfBirth range and an over-fetch of 30', async () => {
      await feed({ minAge: 25, maxAge: 35 });
      expect(lastWhere().where.AND[0].dateOfBirth).toEqual(
        expect.objectContaining({ lte: expect.any(Date), gt: expect.any(Date) })
      );
      expect(lastWhere().take).toBe(30);
    });

    it('age drops a row whose card age is outside the range even when the DB let it pass', async () => {
      jest.useFakeTimers().setSystemTime(new Date(2026, 5, 15));
      try {
        mockPrisma.profile.findMany.mockResolvedValue([
          card('turns-30-today', { dateOfBirth: new Date(1996, 5, 15) }),
          card('turns-30-tomorrow', { dateOfBirth: new Date(1996, 5, 16) }),
        ]);
        const result = await feed({ minAge: 30 });
        expect(result.profiles.map((p) => p.id)).toEqual(['turns-30-today']);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  it('combines filters into one AND, all strict', async () => {
    await feed({
      minAge: 25,
      intentions: ['LONG_TERM'],
      languages: ['nl'],
      familyPlans: ['OPEN'],
      smoking: ['NEVER'],
      maxDistanceKm: 20,
    });
    expect(lastWhere().where.AND).toHaveLength(6);
    expect(lastWhere().where.user).toEqual(expect.objectContaining({ accountStatus: 'ACTIVE' }));
  });

  describe('distance (public snapped km)', () => {
    const at = (id: string, lat: number | null, lng: number | null = 5.0) =>
      card(id, { latitude: lat, longitude: lng });

    it('shown 10 km passes maxDistanceKm=10, shown 11 km does not; takes 30 and slices to 10', async () => {
      mockPrisma.profile.findMany.mockResolvedValue([at('ten', 52.09), at('eleven', 52.1)]);

      const result = await feed({ maxDistanceKm: 10 });

      expect(result.profiles.map((p) => [p.id, p.distanceKm])).toEqual([['ten', 10]]);
      expect(lastWhere().take).toBe(30);
      expect(lastWhere().where.AND[0]).toEqual(
        expect.objectContaining({ latitude: expect.objectContaining({ gte: expect.any(Number) }) })
      );
    });

    it('fills a page from further batches (up to 3 of 30) when the first ones are mostly filtered out', async () => {
      const far = (prefix: string) =>
        Array.from({ length: 30 }, (_, i) => at(`${prefix}${i}`, 53.0)); // ~111 km: shown 100
      const near = Array.from({ length: 4 }, (_, i) => at(`near${i}`, 52.0));
      mockPrisma.profile.findMany
        .mockResolvedValueOnce([...far('a')].slice(0, 30))
        .mockResolvedValueOnce([...near, ...far('b').slice(0, 26)])
        .mockResolvedValueOnce([at('last', 52.0)]);

      const result = await feed({ maxDistanceKm: 5 });

      expect(mockPrisma.profile.findMany).toHaveBeenCalledTimes(3);
      expect(mockPrisma.profile.findMany.mock.calls.map((c) => [c[0].take, c[0].skip])).toEqual([
        [30, 0],
        [30, 30],
        [30, 60],
      ]);
      expect(result.profiles.map((p) => p.id)).toEqual([
        'near0',
        'near1',
        'near2',
        'near3',
        'last',
      ]);
    });

    it('orders batches by a unique tie-breaker and never returns a profile twice', async () => {
      const firstBatch = [
        at('dup', 52.0),
        ...Array.from({ length: 29 }, (_, i) => at(`far${i}`, 53.0)),
      ];
      mockPrisma.profile.findMany
        .mockResolvedValueOnce(firstBatch)
        .mockResolvedValueOnce([at('dup', 52.0), at('other', 52.0)]);

      const result = await feed({ maxDistanceKm: 5 });

      expect(result.profiles.map((p) => p.id)).toEqual(['dup', 'other']);
      expect(mockPrisma.profile.findMany.mock.calls[0][0].orderBy).toEqual([
        { karmaScore: 'desc' },
        { createdAt: 'desc' },
        { userId: 'asc' },
      ]);
    });

    it('stops after 3 batches and after a short batch', async () => {
      mockPrisma.profile.findMany.mockResolvedValue(
        Array.from({ length: 30 }, (_, i) => at(`far${i}`, 53.0))
      );
      expect((await feed({ maxDistanceKm: 5 })).profiles).toEqual([]);
      expect(mockPrisma.profile.findMany).toHaveBeenCalledTimes(3);

      mockPrisma.profile.findMany.mockClear();
      mockPrisma.profile.findMany.mockResolvedValue([at('far', 53.0)]);
      await feed({ maxDistanceKm: 5 });
      expect(mockPrisma.profile.findMany).toHaveBeenCalledTimes(1);
    });

    it('does not fetch more batches once 10 cards matched', async () => {
      mockPrisma.profile.findMany.mockResolvedValue(
        Array.from({ length: 30 }, (_, i) => at(`c${i}`, 52.0))
      );
      const result = await feed({ maxDistanceKm: 5 });
      expect(result.profiles).toHaveLength(10);
      expect(mockPrisma.profile.findMany).toHaveBeenCalledTimes(1);
    });

    it('excludes a candidate without a position', async () => {
      mockPrisma.profile.findMany.mockResolvedValue([at('nowhere', null, null), at('near', 52.0)]);
      const result = await feed({ maxDistanceKm: 5 });
      expect(result.profiles.map((p) => p.id)).toEqual(['near']);
    });

    it('slices to a page of 10 after the exact check', async () => {
      mockPrisma.profile.findMany.mockResolvedValue(
        Array.from({ length: 15 }, (_, i) => at(`c${i}`, 52.0))
      );
      const result = await feed({ maxDistanceKm: 5 });
      expect(result.profiles).toHaveLength(10);
    });

    it('100 means no limit: no box, no over-fetch, far and position-less cards stay', async () => {
      mockPrisma.profile.findMany.mockResolvedValue([
        at('ny', 40.7, -74.0),
        at('nowhere', null, null),
      ]);

      const result = await feed({ maxDistanceKm: 100 });

      expect(lastWhere().where.AND).toBeUndefined();
      expect(lastWhere().take).toBe(10);
      expect(result.profiles).toHaveLength(2);
      expect(result.filters.maxDistanceKm).toBe(100);
    });

    it('viewer without a position: not applied, distanceUnavailable in the response', async () => {
      mockPrisma.profile.findUnique.mockResolvedValue({ latitude: null, longitude: null });
      mockPrisma.profile.findMany.mockResolvedValue([at('far', 40.7, -74.0)]);

      const result = await feed({ maxDistanceKm: 10 });

      expect(result.profiles).toHaveLength(1);
      expect(result.filters.distanceUnavailable).toBe(true);
      expect(lastWhere().where.AND).toBeUndefined();
    });

    it('never puts coordinates, box or raw distance in the response', async () => {
      mockPrisma.profile.findMany.mockResolvedValue([at('ten', 52.09)]);

      const json = JSON.stringify(await feed({ maxDistanceKm: 10 }));

      for (const forbidden of ['latitude', 'longitude', '"lat"', '"lng"', '52.09', 'box']) {
        expect(json).not.toContain(forbidden);
      }
    });
  });

  describe('Vault fallback', () => {
    const vaultWith = (dealbreakers: unknown) =>
      mockVault.getVault.mockResolvedValue({ dealbreakers });

    it('age, intentions and smoking come from the Vault; smoking is lenient on unset', async () => {
      vaultWith({
        physical: { minAge: 28, maxAge: 38 },
        lifestyle: { acceptSmokers: false },
        values: { relationshipGoals: ['LONG_TERM_PARTNER', 'bogus'] },
      });

      const result = await feed();

      expect(result.filters).toEqual({
        minAge: 28,
        maxAge: 38,
        intentions: ['LONG_TERM_PARTNER'],
        smoking: ['NEVER', 'TRYING_TO_QUIT'],
        sources: { minAge: 'vault', maxAge: 'vault', intentions: 'vault', smoking: 'vault' },
      });
      const and = lastWhere().where.AND;
      expect(and).toContainEqual({ datingMode: { in: ['LONG_TERM_PARTNER'] } });
      expect(and).toContainEqual({
        OR: [
          {
            AND: [
              { NOT: { hiddenFields: { has: 'smoking' } } },
              { smoking: { in: ['NEVER', 'TRYING_TO_QUIT'] } },
            ],
          },
          { smoking: null },
          { hiddenFields: { has: 'smoking' } },
          { smoking: 'PREFER_NOT_TO_SAY' },
        ],
      });
    });

    it('a param overrides the Vault per filter and `sources` says so', async () => {
      vaultWith({ physical: { minAge: 28, maxAge: 38 }, lifestyle: { acceptSmokers: false } });

      const result = await feed({ minAge: 30, smoking: ['REGULARLY'] });

      expect(result.filters.minAge).toBe(30);
      expect(result.filters.maxAge).toBe(38);
      expect(result.filters.smoking).toEqual(['REGULARLY']);
      expect(result.filters.sources).toEqual({
        minAge: 'query',
        maxAge: 'vault',
        smoking: 'query',
      });
      expect(lastWhere().where.AND).toContainEqual({
        AND: [{ NOT: { hiddenFields: { has: 'smoking' } } }, { smoking: { in: ['REGULARLY'] } }],
      });
    });

    it('ANY overrides the Vault', async () => {
      vaultWith({
        lifestyle: { acceptSmokers: false },
        values: { relationshipGoals: ['LONG_TERM'] },
      });

      const result = await feed({ smoking: ['ANY'], intentions: ['ANY'] });

      expect(result.filters).toEqual({ sources: {} });
      expect(lastWhere().where.AND).toBeUndefined();
    });

    it('skips reading the Vault when every Vault-capable filter is given', async () => {
      await feed({ minAge: 20, maxAge: 30, intentions: ['ANY'], smoking: ['ANY'] });
      expect(mockVault.getVault).not.toHaveBeenCalled();
    });

    it('no Vault: no Vault filters, feed 200 with cards', async () => {
      mockVault.getVault.mockResolvedValue(null);
      mockPrisma.profile.findMany.mockResolvedValue([card('a')]);

      const result = await feed();

      expect(result.profiles).toHaveLength(1);
      expect(result.filters).toEqual({ sources: {} });
    });

    it('empty Vault: no Vault filters', async () => {
      vaultWith({});
      const result = await feed();
      expect(result.filters).toEqual({ sources: {} });
    });

    it('decrypt failure: warns without contents, feed still returns, no Vault filters', async () => {
      mockVault.getVault.mockRejectedValue(new Error('Vault data could not be read'));
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      mockPrisma.profile.findMany.mockResolvedValue([card('a')]);

      const result = await feed();

      expect(result.profiles).toHaveLength(1);
      expect(result.filters).toEqual({ sources: {} });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]![0])).not.toContain('could not be read');
    });
  });

  it('a free user gets the filters: the same call for Premium and free, no gate', async () => {
    await expect(feed({ languages: ['nl'] }, false)).resolves.toMatchObject({
      dailyLimit: 10,
      filters: { languages: ['nl'], sources: { languages: 'query' } },
    });
    await expect(feed({ languages: ['nl'] }, true)).resolves.toMatchObject({ dailyLimit: 25 });
  });

  it('filters do not change remainingPicks or dailyLimit', async () => {
    mockPrisma.like.findMany.mockResolvedValue([{ toUserId: 'x' }, { toUserId: 'y' }]);
    const plain = await feed();
    const filtered = await feed({ smoking: ['NEVER'] });
    expect(filtered.remainingPicks).toBe(plain.remainingPicks);
    expect(filtered.dailyLimit).toBe(plain.dailyLimit);
  });

  it('religion and politics are not part of the response filters', async () => {
    const json = JSON.stringify(await feed({ minAge: 20 }));
    expect(json).not.toMatch(/religion|politic/i);
  });
});
