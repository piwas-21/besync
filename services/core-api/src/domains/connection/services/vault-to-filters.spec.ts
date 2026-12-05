/**
 * Vault to Filters v3 mapping (T-222): keys, old intention keys, priority and the cap of 3.
 */

import {
  DEALBREAKER_PRIORITY,
  LEGACY_GOAL_MAP,
  mapGoals,
  mapVaultToFilters,
  pickDealbreakers,
} from './vault-to-filters';
import { DATING_MODES, MAX_DEALBREAKERS } from '../dto/discovery-filters.dto';

const FULL = {
  physical: { minAge: 28, maxAge: 38, minHeight: 170, maxHeight: 190 },
  lifestyle: {
    acceptSmokers: false,
    acceptDrinkers: false,
    acceptWithChildren: false,
    acceptPetOwners: false,
  },
  values: { relationshipGoals: ['SERIOUS'], educationLevels: ['MASTERS', 'PHD'] },
};

describe('mapVaultToFilters', () => {
  it('maps every Vault key that has a filter', () => {
    expect(mapVaultToFilters(FULL).filters).toEqual({
      minAge: 28,
      maxAge: 38,
      minHeightCm: 170,
      maxHeightCm: 190,
      smoking: ['NEVER', 'TRYING_TO_QUIT'],
      drinking: ['NEVER', 'SOBER'],
      kids: ['NONE'],
      intentions: ['LONG_TERM', 'LONG_TERM_PARTNER'],
      education: ['MASTERS', 'PHD'],
    });
  });

  it('leaves accepting answers and pets (no filter) out', () => {
    const { filters } = mapVaultToFilters({
      lifestyle: {
        acceptSmokers: true,
        acceptDrinkers: true,
        acceptWithChildren: true,
        acceptPetOwners: false,
      },
    });
    expect(filters).toEqual({});
  });

  it('is empty for no Vault, an empty Vault and malformed data', () => {
    expect(mapVaultToFilters(null).filters).toEqual({});
    expect(mapVaultToFilters({}).filters).toEqual({});
    expect(
      mapVaultToFilters({
        physical: { minAge: 'x' as unknown as number, maxAge: 500, minHeight: 20 },
        values: {
          relationshipGoals: 'LONG_TERM' as unknown as string[],
          educationLevels: ['NOPE'],
        },
      }).filters
    ).toEqual({});
  });

  it('puts a swapped range in order instead of losing it', () => {
    expect(mapVaultToFilters({ physical: { minAge: 40, maxAge: 30 } }).filters).toEqual({
      minAge: 30,
      maxAge: 40,
    });
  });
});

describe('mapGoals (old intention keys)', () => {
  it('maps each of the four old Vault goals to current intention keys', () => {
    expect(mapGoals(['CASUAL'])).toEqual(['CASUAL', 'SHORT_TERM']);
    expect(mapGoals(['DATING'])).toEqual(['OPEN_TO_EITHER', 'SHORT_TERM', 'LONG_TERM']);
    expect(mapGoals(['SERIOUS'])).toEqual(['LONG_TERM', 'LONG_TERM_PARTNER']);
    expect(mapGoals(['MARRIAGE'])).toEqual(['LONG_TERM_PARTNER']);
  });

  it('every mapped value is a current intention (DatingMode)', () => {
    for (const values of Object.values(LEGACY_GOAL_MAP)) {
      for (const v of values) expect(DATING_MODES).toContain(v);
    }
  });

  it('passes current keys through, drops unknown ones, removes duplicates', () => {
    expect(mapGoals(['FIGURING_OUT', 'bogus', 'SERIOUS', 'LONG_TERM'])).toEqual([
      'FIGURING_OUT',
      'LONG_TERM',
      'LONG_TERM_PARTNER',
    ]);
    expect(mapGoals(undefined)).toEqual([]);
  });

  it('fits the intentions filter cap (6) whatever is selected', () => {
    expect(mapGoals(['CASUAL', 'DATING', 'SERIOUS', 'MARRIAGE', 'FIGURING_OUT'])).toHaveLength(6);
  });
});

describe('pickDealbreakers (cap of 3, documented order)', () => {
  it('takes the three highest-priority preferences, the rest stay soft', () => {
    const { filters } = mapVaultToFilters(FULL);
    const picked = pickDealbreakers(filters);
    expect(picked).toEqual(['intentions', 'smoking', 'kids']);
    expect(picked.length).toBeLessThanOrEqual(MAX_DEALBREAKERS);
  });

  it('age never uses a slot', () => {
    const { filters } = mapVaultToFilters({ physical: { minAge: 30, maxAge: 40 } });
    expect(pickDealbreakers(filters)).toEqual([]);
  });

  it('skips a preference without a value and respects the free slots', () => {
    const { filters } = mapVaultToFilters({
      physical: { minHeight: 170 },
      values: { educationLevels: ['PHD'] },
    });
    expect(pickDealbreakers(filters)).toEqual(['height', 'education']);
    expect(pickDealbreakers(filters, 1)).toEqual(['height']);
    expect(pickDealbreakers(filters, 0)).toEqual([]);
  });

  it('the order is intentions, smoking, kids, drinking, height, education', () => {
    expect([...DEALBREAKER_PRIORITY]).toEqual([
      'intentions',
      'smoking',
      'kids',
      'drinking',
      'height',
      'education',
    ]);
  });
});
