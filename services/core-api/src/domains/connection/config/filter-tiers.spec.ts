/**
 * Premium filter tiers (T-228): the single config list and the pure query gate.
 */

import { DEALBREAKER_KEYS, FILTER_ANY } from '../dto/discovery-filters.dto';
import {
  PREMIUM_FILTER_KEYS,
  gateQuery,
  hasActiveField,
  isPremiumKey,
  queryFieldsOf,
  type PremiumableKey,
} from './filter-tiers';

describe('PREMIUM_FILTER_KEYS (AC-S1)', () => {
  it('is the Advanced set, in the canonical key order', () => {
    expect(PREMIUM_FILTER_KEYS).toEqual([
      'height',
      'lookingFor',
      'education',
      'exercise',
      'drinking',
      'smoking',
      'cannabis',
      'starSign',
      'interests',
    ]);
    const order = DEALBREAKER_KEYS.filter((k) => PREMIUM_FILTER_KEYS.includes(k));
    expect(order.sort()).toEqual([...PREMIUM_FILTER_KEYS].sort());
  });

  it('never lists a basic: intentions, family plans, kids, languages and verified stay free', () => {
    for (const free of ['intentions', 'familyPlans', 'kids', 'languages', 'verified']) {
      expect(isPremiumKey(free)).toBe(false);
    }
    expect(isPremiumKey('age')).toBe(false);
    expect(isPremiumKey('distance')).toBe(false);
  });
});

describe('gateQuery', () => {
  const premiumQuery = {
    minAge: 25,
    maxAge: 40,
    maxDistanceKm: 30,
    languages: ['nl'],
    kids: ['NONE'],
    verifiedOnly: true,
    minHeightCm: 180,
    smoking: ['NEVER'],
    interests: ['hiking'],
    lookingFor: ['kindness'],
    education: ['BACHELORS'],
    exercise: ['ACTIVE'],
    drinking: ['SOCIALLY'],
    cannabis: ['NEVER'],
    starSign: ['LEO'],
    runOut: true,
  };

  it('a free caller loses every Premium value and keeps the free ones', () => {
    const { query, paused } = gateQuery(premiumQuery, false);
    expect(query).toEqual({
      minAge: 25,
      maxAge: 40,
      maxDistanceKm: 30,
      languages: ['nl'],
      kids: ['NONE'],
      verifiedOnly: true,
      runOut: true,
    });
    expect(paused).toEqual([...PREMIUM_FILTER_KEYS]);
  });

  it('does not mutate the query it was given', () => {
    const input = { smoking: ['NEVER'], dealbreakers: ['smoking', 'languages'] };
    const copy = JSON.parse(JSON.stringify(input));
    gateQuery(input, false);
    expect(input).toEqual(copy);
  });

  it('a Premium caller passes unchanged and nothing is paused', () => {
    const result = gateQuery(premiumQuery, true);
    expect(result.query).toBe(premiumQuery);
    expect(result.paused).toEqual([]);
  });

  it('drops Premium dealbreakers; an emptied list becomes ANY, a mixed one keeps the free key', () => {
    expect(gateQuery({ dealbreakers: ['smoking'] }, false).query.dealbreakers).toEqual([
      FILTER_ANY,
    ]);
    const mixed = gateQuery({ smoking: ['NEVER'], dealbreakers: ['smoking', 'languages'] }, false);
    expect(mixed.query.dealbreakers).toEqual(['languages']);
    expect(mixed.paused).toEqual(['smoking']);
  });

  it('leaves dealbreakers and flexible absent when the request had none', () => {
    const { query } = gateQuery({ smoking: ['NEVER'] }, false);
    expect(query.dealbreakers).toBeUndefined();
    expect(query.flexible).toBeUndefined();
  });

  it('removes Premium keys from flexible', () => {
    const { query } = gateQuery({ flexible: ['smoking', 'languages'] }, false);
    expect(query.flexible).toEqual(['languages']);
  });

  it('names a Premium dealbreaker as paused even without a value; an ANY value is not paused', () => {
    expect(gateQuery({ dealbreakers: ['height'] }, false).paused).toEqual(['height']);
    expect(gateQuery({ smoking: [FILTER_ANY] }, false).paused).toEqual([]);
  });

  it('with an empty list every gate is a no-op (AC-S6)', () => {
    const none: readonly PremiumableKey[] = [];
    const result = gateQuery(premiumQuery, false, none);
    expect(result.query).toBe(premiumQuery);
    expect(result.paused).toEqual([]);
  });

  it('a custom list gates only its keys', () => {
    const { query, paused } = gateQuery({ smoking: ['NEVER'], drinking: ['SOCIALLY'] }, false, [
      'drinking',
    ]);
    expect(query).toEqual({ smoking: ['NEVER'] });
    expect(paused).toEqual(['drinking']);
  });
});

describe('helpers', () => {
  it('height lives in two fields, verified in verifiedOnly', () => {
    expect(queryFieldsOf('height')).toEqual(['minHeightCm', 'maxHeightCm']);
    expect(queryFieldsOf('verified')).toEqual(['verifiedOnly']);
  });

  it('hasActiveField ignores ANY, empty lists and false', () => {
    expect(hasActiveField({ smoking: [FILTER_ANY] }, 'smoking')).toBe(false);
    expect(hasActiveField({ smoking: [] }, 'smoking')).toBe(false);
    expect(hasActiveField({ verifiedOnly: false }, 'verified')).toBe(false);
    expect(hasActiveField({ maxHeightCm: 170 }, 'height')).toBe(true);
  });
});
