/**
 * T-219: a hidden field, or a "prefer not to say" value, counts as UNSET in other people's
 * filters and ranking: strict filters exclude, flexible filters miss, the Vault smoking path
 * lets it through like null.
 */

import { buildFilterWhere, flexibleMisses, resolveFeedFilters } from './discovery-filters';
import type { DiscoveryFeedQuery } from '../dto/discovery-filters.dto';

const VIEWER = { latitude: 52.0, longitude: 5.0 };
const NOW = new Date(2026, 5, 15);

const resolve = (query: DiscoveryFeedQuery, vault = null) =>
  resolveFeedFilters(query, vault, VIEWER);
const candidate = (over: Record<string, unknown> = {}) => ({
  dateOfBirth: new Date(1995, 0, 1),
  latitude: 52.0,
  longitude: 5.0,
  ...over,
});

describe('strict filters (Prisma where)', () => {
  it('wraps every list column so a hidden key never matches', () => {
    const where = buildFilterWhere(resolve({ drinking: ['SOCIALLY'] }), VIEWER, NOW);
    expect(where).toEqual([
      { AND: [{ NOT: { hiddenFields: { has: 'drinking' } } }, { drinking: { in: ['SOCIALLY'] } }] },
    ]);
  });

  it('wraps array columns and renamed columns with the column name as the key', () => {
    const where = buildFilterWhere(
      resolve({ languages: ['nl'], familyPlans: ['WANTS'] }),
      VIEWER,
      NOW
    );
    expect(where).toEqual(
      expect.arrayContaining([
        {
          AND: [
            { NOT: { hiddenFields: { has: 'languages' } } },
            { languages: { hasSome: ['nl'] } },
          ],
        },
        {
          AND: [{ NOT: { hiddenFields: { has: 'kidsWants' } } }, { kidsWants: { in: ['WANTS'] } }],
        },
      ])
    );
  });

  it('wraps the height range', () => {
    const where = buildFilterWhere(resolve({ minHeightCm: 170 }), VIEWER, NOW);
    expect(where).toEqual([
      { AND: [{ NOT: { hiddenFields: { has: 'heightCm' } } }, { heightCm: { gte: 170 } }] },
    ]);
  });

  it('leaves flexible filters out of the where, as before', () => {
    const where = buildFilterWhere(
      resolve({ drinking: ['SOCIALLY'], flexible: ['drinking'] }),
      VIEWER,
      NOW
    );
    expect(where).toEqual([]);
  });
});

describe('flexible ranking', () => {
  const flex = (query: DiscoveryFeedQuery) =>
    resolve({
      ...query,
      flexible: [Object.keys(query)[0]!.replace(/^minHeightCm$/, 'height')] as never,
    }).filters;

  it('a hidden list value counts as a miss, whatever it is', () => {
    const filters = flex({ drinking: ['SOCIALLY'] });
    expect(flexibleMisses(candidate({ drinking: 'SOCIALLY' }), filters, VIEWER)).toBe(0);
    expect(
      flexibleMisses(
        candidate({ drinking: 'SOCIALLY', hiddenFields: ['drinking'] }),
        filters,
        VIEWER
      )
    ).toBe(1);
  });

  it('a hidden array value counts as a miss', () => {
    const filters = flex({ interests: ['hiking'] });
    expect(
      flexibleMisses(
        candidate({ interests: ['hiking'], hiddenFields: ['interests'] }),
        filters,
        VIEWER
      )
    ).toBe(1);
  });

  it('a hidden height counts as a miss', () => {
    const filters = flex({ minHeightCm: 170 });
    expect(flexibleMisses(candidate({ heightCm: 180 }), filters, VIEWER)).toBe(0);
    expect(
      flexibleMisses(candidate({ heightCm: 180, hiddenFields: ['heightCm'] }), filters, VIEWER)
    ).toBe(1);
  });

  it('"prefer not to say" counts as a miss', () => {
    const filters = flex({ drinking: ['SOCIALLY'] });
    expect(flexibleMisses(candidate({ drinking: 'PREFER_NOT_TO_SAY' }), filters, VIEWER)).toBe(1);
  });
});

describe('Vault smoking (lenient)', () => {
  const vault = { lifestyle: { acceptSmokers: false } } as never;

  it('lets a hidden or "prefer not to say" smoking value through like null, in the where', () => {
    const resolved = resolve({}, vault);
    expect(resolved.smokingLenient).toBe(true);
    const [clause] = buildFilterWhere(resolved, VIEWER, NOW) as [{ OR: unknown[] }];
    expect(clause.OR).toEqual(
      expect.arrayContaining([
        { smoking: null },
        { hiddenFields: { has: 'smoking' } },
        { smoking: 'PREFER_NOT_TO_SAY' },
      ])
    );
    // The allowed values only count when they are shown.
    expect(clause.OR[0]).toEqual({
      AND: [
        { NOT: { hiddenFields: { has: 'smoking' } } },
        { smoking: { in: ['NEVER', 'TRYING_TO_QUIT'] } },
      ],
    });
  });

  it('in memory: hidden and "prefer not to say" pass like null; a shown smoker value is still checked', () => {
    const filters = resolve({ flexible: ['smoking'], smoking: ['NEVER'] }).filters;
    expect(flexibleMisses(candidate({ smoking: 'REGULARLY' }), filters, VIEWER, true)).toBe(1);
    expect(
      flexibleMisses(
        candidate({ smoking: 'NEVER', hiddenFields: ['smoking'] }),
        filters,
        VIEWER,
        true
      )
    ).toBe(0);
    expect(flexibleMisses(candidate({ smoking: 'PREFER_NOT_TO_SAY' }), filters, VIEWER, true)).toBe(
      0
    );
    expect(flexibleMisses(candidate({ smoking: null }), filters, VIEWER, true)).toBe(0);
    // Without the lenient Vault path the same candidates miss.
    expect(
      flexibleMisses(
        candidate({ smoking: 'NEVER', hiddenFields: ['smoking'] }),
        filters,
        VIEWER,
        false
      )
    ).toBe(1);
  });
});
