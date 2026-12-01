/**
 * Discover filters (T-118): merge, where, bounding box, exact public checks.
 */

import {
  DISTANCE_BOX_MARGIN_KM,
  buildFilterWhere,
  distanceBoundingBox,
  matchesPublicFilters,
  needsInMemoryCheck,
  readVaultDealbreakers,
  resolveFeedFilters,
  vaultMayApply,
} from './discovery-filters';
import { haversineKm } from '../../../common/geo/distance';

const NOW = new Date(2026, 5, 15); // 15 June 2026, local
const VIEWER = { latitude: 52.0, longitude: 5.0 };

describe('resolveFeedFilters', () => {
  it('returns empty filters with no params and no Vault', () => {
    const { filters, smokingLenient } = resolveFeedFilters({}, null, VIEWER);
    expect(filters).toEqual({ sources: {} });
    expect(smokingLenient).toBe(false);
  });

  it('takes params as source "query"', () => {
    const { filters } = resolveFeedFilters(
      {
        minAge: 25,
        maxAge: 35,
        maxDistanceKm: 20,
        intentions: ['LONG_TERM'],
        languages: ['nl', 'nl'],
        familyPlans: ['WANTS'],
        smoking: ['NEVER'],
      },
      null,
      VIEWER
    );
    expect(filters).toEqual({
      minAge: 25,
      maxAge: 35,
      maxDistanceKm: 20,
      intentions: ['LONG_TERM'],
      languages: ['nl'],
      familyPlans: ['WANTS'],
      smoking: ['NEVER'],
      sources: {
        minAge: 'query',
        maxAge: 'query',
        maxDistanceKm: 'query',
        intentions: 'query',
        languages: 'query',
        familyPlans: 'query',
        smoking: 'query',
      },
    });
  });

  it('falls back to the Vault for age, intentions and smoking (source "vault")', () => {
    const { filters, smokingLenient } = resolveFeedFilters(
      {},
      {
        physical: { minAge: 28, maxAge: 38, minHeight: 170 },
        lifestyle: { acceptSmokers: false, acceptDrinkers: false },
        values: { relationshipGoals: ['LONG_TERM', 'NOT_A_MODE', 'LONG_TERM'] },
      },
      VIEWER
    );
    expect(filters).toEqual({
      minAge: 28,
      maxAge: 38,
      intentions: ['LONG_TERM'],
      smoking: ['NEVER', 'TRYING_TO_QUIT'],
      sources: { minAge: 'vault', maxAge: 'vault', intentions: 'vault', smoking: 'vault' },
    });
    expect(smokingLenient).toBe(true);
  });

  it('keeps Vault gaps empty: no valid goals, acceptSmokers true or unset', () => {
    const { filters } = resolveFeedFilters(
      {},
      {
        lifestyle: { acceptSmokers: true },
        values: { relationshipGoals: ['bogus'] },
      },
      VIEWER
    );
    expect(filters).toEqual({ sources: {} });
  });

  it('lets a param win over the Vault per key and marks mixed sources', () => {
    const { filters } = resolveFeedFilters(
      { minAge: 30, smoking: ['SOCIALLY'] },
      { physical: { minAge: 20, maxAge: 45 }, lifestyle: { acceptSmokers: false } },
      VIEWER
    );
    expect(filters.minAge).toBe(30);
    expect(filters.maxAge).toBe(45);
    expect(filters.smoking).toEqual(['SOCIALLY']);
    expect(filters.sources).toEqual({ minAge: 'query', maxAge: 'vault', smoking: 'query' });
  });

  it('does not let a Vault bound contradict an explicit param bound', () => {
    const { filters } = resolveFeedFilters({ minAge: 40 }, { physical: { maxAge: 35 } }, VIEWER);
    expect(filters.minAge).toBe(40);
    expect(filters.maxAge).toBeUndefined();
    expect(filters.sources).toEqual({ minAge: 'query' });
  });

  it('ANY switches a filter off, also against the Vault', () => {
    const { filters, smokingLenient } = resolveFeedFilters(
      { intentions: ['ANY'], smoking: ['ANY'], languages: ['ANY'], familyPlans: ['ANY'] },
      {
        lifestyle: { acceptSmokers: false },
        values: { relationshipGoals: ['LONG_TERM'] },
      },
      VIEWER
    );
    expect(filters).toEqual({ sources: {} });
    expect(smokingLenient).toBe(false);
  });

  it('ignores a malformed Vault payload', () => {
    const { filters } = resolveFeedFilters(
      {},
      {
        physical: { minAge: 'x' as unknown as number, maxAge: 500 },
        values: { relationshipGoals: 'LONG_TERM' as unknown as string[] },
      },
      VIEWER
    );
    expect(filters).toEqual({ sources: {} });
  });

  it('flags distanceUnavailable when the viewer has no position, still echoing the value', () => {
    const none = resolveFeedFilters({ maxDistanceKm: 10 }, null, null).filters;
    expect(none.distanceUnavailable).toBe(true);
    expect(none.maxDistanceKm).toBe(10);
    const nullish = resolveFeedFilters({ maxDistanceKm: 10 }, null, {
      latitude: null,
      longitude: 5,
    });
    expect(nullish.filters.distanceUnavailable).toBe(true);
    expect(
      resolveFeedFilters({ maxDistanceKm: 10 }, null, VIEWER).filters.distanceUnavailable
    ).toBeUndefined();
  });

  it('does not flag unavailable for 100 (no limit) or for no distance filter', () => {
    expect(
      resolveFeedFilters({ maxDistanceKm: 100 }, null, null).filters.distanceUnavailable
    ).toBeUndefined();
    expect(resolveFeedFilters({}, null, null).filters.distanceUnavailable).toBeUndefined();
  });
});

describe('vaultMayApply', () => {
  it('is false only when every Vault-capable filter is given', () => {
    expect(vaultMayApply({})).toBe(true);
    expect(vaultMayApply({ minAge: 20, maxAge: 30, intentions: ['ANY'], smoking: ['ANY'] })).toBe(
      false
    );
    expect(vaultMayApply({ minAge: 20, maxAge: 30, intentions: ['ANY'] })).toBe(true);
  });
});

describe('buildFilterWhere', () => {
  const where = (query: Parameters<typeof resolveFeedFilters>[0], vault = null as never) => {
    const resolved = resolveFeedFilters(query, vault, VIEWER);
    return buildFilterWhere(resolved, VIEWER, NOW);
  };

  it('is empty without filters, for 100 km and for an unavailable distance', () => {
    expect(where({})).toEqual([]);
    expect(where({ maxDistanceKm: 100 })).toEqual([]);
    const resolved = resolveFeedFilters({ maxDistanceKm: 10 }, null, null);
    expect(buildFilterWhere(resolved, null, NOW)).toEqual([]);
  });

  it('maps each list filter to a strict clause', () => {
    expect(
      where({
        intentions: ['LONG_TERM'],
        languages: ['nl', 'en'],
        familyPlans: ['WANTS'],
        smoking: ['NEVER'],
      })
    ).toEqual([
      { datingMode: { in: ['LONG_TERM'] } },
      {
        AND: [
          { NOT: { hiddenFields: { has: 'languages' } } },
          { languages: { hasSome: ['nl', 'en'] } },
        ],
      },
      { AND: [{ NOT: { hiddenFields: { has: 'kidsWants' } } }, { kidsWants: { in: ['WANTS'] } }] },
      { AND: [{ NOT: { hiddenFields: { has: 'smoking' } } }, { smoking: { in: ['NEVER'] } }] },
    ]);
  });

  it('lets unset smoking through for the Vault-derived filter only', () => {
    const resolved = resolveFeedFilters({}, { lifestyle: { acceptSmokers: false } }, VIEWER);
    expect(buildFilterWhere(resolved, VIEWER, NOW)).toEqual([
      {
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
      },
    ]);
  });

  it('maps age to a date-of-birth range with one day of slack each way', () => {
    const [clause] = where({ minAge: 30, maxAge: 40 }) as {
      dateOfBirth: { lte: Date; gt: Date };
    }[];
    // minAge 30: born on or before 15 Jun 1996 (+1 day slack)
    expect(clause!.dateOfBirth.lte).toEqual(new Date(1996, 5, 16));
    // maxAge 40: born after 15 Jun 1985 (-1 day slack)
    expect(clause!.dateOfBirth.gt).toEqual(new Date(1985, 5, 14));
  });

  it('adds a bounding box for an applied distance filter', () => {
    const clauses = where({ maxDistanceKm: 10 }) as { latitude: { gte: number; lte: number } }[];
    expect(clauses).toHaveLength(1);
    expect(clauses[0]!.latitude.gte).toBeLessThan(52 - 12 / 111.2);
    expect(clauses[0]!.latitude.lte).toBeGreaterThan(52 + 12 / 111.2);
  });
});

describe('distanceBoundingBox', () => {
  it('contains every point whose snapped haversine is within max + margin', () => {
    const viewer = { latitude: 52.0, longitude: 5.0 };
    const box = distanceBoundingBox(viewer, 10) as {
      latitude: { gte: number; lte: number };
      longitude: { gte: number; lte: number };
    };
    const reach = 10 + DISTANCE_BOX_MARGIN_KM;
    for (let bearing = 0; bearing < 360; bearing += 5) {
      const rad = (bearing * Math.PI) / 180;
      const lat = 52 + ((reach * Math.cos(rad)) / 6371) * (180 / Math.PI);
      const lng =
        5 + ((reach * Math.sin(rad)) / (6371 * Math.cos((52 * Math.PI) / 180))) * (180 / Math.PI);
      expect(haversineKm(52, 5, lat, lng)).toBeLessThan(reach + 0.2);
      expect(lat).toBeGreaterThanOrEqual(box.latitude.gte);
      expect(lat).toBeLessThanOrEqual(box.latitude.lte);
      expect(lng).toBeGreaterThanOrEqual(box.longitude.gte);
      expect(lng).toBeLessThanOrEqual(box.longitude.lte);
    }
  });

  it('is tight for short distances (half-side about max + margin, not several km more)', () => {
    const box = distanceBoundingBox({ latitude: 52.0, longitude: 5.0 }, 1) as {
      latitude: { gte: number; lte: number };
    };
    const halfSideKm = ((box.latitude.lte - box.latitude.gte) / 2) * 111.19;
    expect(halfSideKm).toBeGreaterThanOrEqual(1 + DISTANCE_BOX_MARGIN_KM - 0.05);
    expect(halfSideKm).toBeLessThan(3.5);
  });

  it('keeps worst-case snapping + rounding (about 2.1 km) inside the margin', () => {
    expect(DISTANCE_BOX_MARGIN_KM).toBeGreaterThan(2 * 0.0071 * 111.2 + 0.5);
  });

  it('leaves longitude open near the poles and across the antimeridian', () => {
    expect(distanceBoundingBox({ latitude: 89.9, longitude: 0 }, 50)).not.toHaveProperty(
      'longitude'
    );
    expect(distanceBoundingBox({ latitude: 0, longitude: 179.99 }, 50)).not.toHaveProperty(
      'longitude'
    );
    expect(distanceBoundingBox({ latitude: 0, longitude: 0 }, 50)).toHaveProperty('longitude');
  });

  it('clamps latitude to +-90', () => {
    const box = distanceBoundingBox({ latitude: 89.99, longitude: 0 }, 100);
    expect(box.latitude.lte).toBe(90);
  });
});

describe('matchesPublicFilters', () => {
  const dob = (y: number, m: number, d: number) => new Date(y, m, d);
  const filtersFor = (q: Parameters<typeof resolveFeedFilters>[0], viewer = VIEWER as never) =>
    resolveFeedFilters(q, null, viewer).filters;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(NOW);
  });
  afterEach(() => jest.useRealTimers());

  it('passes everything without filters', () => {
    expect(matchesPublicFilters({ dateOfBirth: dob(2000, 0, 1) }, { sources: {} }, null)).toBe(
      true
    );
  });

  it('checks the age as shown on the card, birthday edge included', () => {
    const f = filtersFor({ minAge: 30, maxAge: 30 });
    // turns 30 today (15 Jun 1996) -> 30
    expect(matchesPublicFilters({ dateOfBirth: dob(1996, 5, 15) }, f, VIEWER)).toBe(true);
    // turns 30 tomorrow -> still 29
    expect(matchesPublicFilters({ dateOfBirth: dob(1996, 5, 16) }, f, VIEWER)).toBe(false);
    // turned 31 today -> 31 (maxAge 30 excludes)
    expect(matchesPublicFilters({ dateOfBirth: dob(1995, 5, 15) }, f, VIEWER)).toBe(false);
    // turns 31 tomorrow -> still 30
    expect(matchesPublicFilters({ dateOfBirth: dob(1995, 5, 16) }, f, VIEWER)).toBe(true);
  });

  it('compares the public snapped km: shown 10 passes maxDistanceKm=10, shown 11 does not', () => {
    const f = filtersFor({ maxDistanceKm: 10 });
    const at = (lat: number) => ({ dateOfBirth: dob(1995, 0, 1), latitude: lat, longitude: 5.0 });
    expect(matchesPublicFilters(at(52.09), f, VIEWER)).toBe(true); // public 10
    expect(matchesPublicFilters(at(52.1), f, VIEWER)).toBe(false); // public 11
  });

  it('excludes candidates without a position when the distance filter applies', () => {
    const f = filtersFor({ maxDistanceKm: 10 });
    expect(
      matchesPublicFilters(
        { dateOfBirth: dob(1995, 0, 1), latitude: null, longitude: null },
        f,
        VIEWER
      )
    ).toBe(false);
  });

  it('does not filter on distance for 100 (no limit) or without a viewer position', () => {
    const far = { dateOfBirth: dob(1995, 0, 1), latitude: 40.7, longitude: -74.0 };
    expect(matchesPublicFilters(far, filtersFor({ maxDistanceKm: 100 }), VIEWER)).toBe(true);
    const none = filtersFor({ maxDistanceKm: 10 }, null as never);
    expect(matchesPublicFilters(far, none, null)).toBe(true);
    expect(
      matchesPublicFilters(
        { dateOfBirth: dob(1995, 0, 1), latitude: null, longitude: null },
        filtersFor({ maxDistanceKm: 100 }),
        VIEWER
      )
    ).toBe(true);
  });
});

describe('needsInMemoryCheck', () => {
  it('is true for age or an applied distance only', () => {
    expect(needsInMemoryCheck({ sources: {} })).toBe(false);
    expect(needsInMemoryCheck({ minAge: 20, sources: {} })).toBe(true);
    expect(needsInMemoryCheck({ maxDistanceKm: 10, sources: {} })).toBe(true);
    expect(needsInMemoryCheck({ maxDistanceKm: 100, sources: {} })).toBe(false);
    expect(needsInMemoryCheck({ maxDistanceKm: 10, distanceUnavailable: true, sources: {} })).toBe(
      false
    );
    expect(needsInMemoryCheck({ smoking: ['NEVER'], sources: {} })).toBe(false);
  });
});

describe('readVaultDealbreakers', () => {
  const logger = { warn: jest.fn() };
  beforeEach(() => logger.warn.mockClear());

  it('returns the decrypted dealbreakers', async () => {
    const vault = {
      getVault: jest.fn().mockResolvedValue({ dealbreakers: { physical: { minAge: 25 } } }),
    };
    await expect(readVaultDealbreakers(vault, 'u1', logger)).resolves.toEqual({
      physical: { minAge: 25 },
    });
  });

  it('returns null when there is no Vault', async () => {
    const vault = { getVault: jest.fn().mockResolvedValue(null) };
    await expect(readVaultDealbreakers(vault, 'u1', logger)).resolves.toBeNull();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('returns null and warns without contents when decryption fails', async () => {
    const vault = { getVault: jest.fn().mockRejectedValue(new Error('secret-ish text')) };
    await expect(readVaultDealbreakers(vault, 'u1', logger)).resolves.toBeNull();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(String(logger.warn.mock.calls[0][0])).not.toContain('secret-ish');
  });
});
