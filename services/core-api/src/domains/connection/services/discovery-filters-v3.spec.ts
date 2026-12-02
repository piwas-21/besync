/**
 * Discover filters v3 (T-217): dealbreaker cap in the DTO, soft-by-default preferences, mutual
 * dealbreakers (both ways, empty and "Prefer not to say"), run-out widening, count rounding,
 * stored settings.
 */

import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DiscoveryFeedQueryDto, type DiscoveryFeedQuery } from '../dto/discovery-filters.dto';
import {
  buildFilterWhere,
  canWiden,
  flexibleMisses,
  matchesPublicFilters,
  resolveFeedFilters,
  widenFilters,
  type FilterCandidate,
} from './discovery-filters';
import { meetsTheirDealbreakers as meetsWith, storedDealbreakers } from './mutual-dealbreakers';
import { stripUnanswered } from './viewer-answers';
import { toStoredSettings } from './filter-settings-values';
import { roundAdds, roundCount } from './discovery-count.service';

/** Owners here count as Premium: these tests are about the rules, not the tier (T-228). */
const meetsTheirDealbreakers = (
  viewer: FilterCandidate,
  theirs: Parameters<typeof meetsWith>[1],
  owner?: FilterCandidate | null
) => meetsWith(viewer, theirs, owner, { ownerPremium: true });

const VIEWER = { latitude: 52.0, longitude: 5.0 };
const resolve = (query: DiscoveryFeedQuery) => resolveFeedFilters(query, VIEWER);

const parse = (q: Record<string, unknown>) =>
  plainToInstance(DiscoveryFeedQueryDto, q, { enableImplicitConversion: true });
const errorsFor = async (q: Record<string, unknown>) =>
  (await validate(parse(q), { whitelist: true, forbidNonWhitelisted: true })).map(
    (e) => e.property
  );

const person = (over: Record<string, unknown> = {}): FilterCandidate =>
  ({ dateOfBirth: new Date(1995, 0, 1), latitude: 52, longitude: 5, ...over }) as FilterCandidate;

describe('dealbreakers in the DTO (T-217)', () => {
  it('accepts up to 3 dealbreakers and rejects a 4th', async () => {
    expect(await errorsFor({ dealbreakers: 'height,smoking,kids' })).toEqual([]);
    expect(await errorsFor({ dealbreakers: 'height,smoking,kids,drinking' })).toContain(
      'dealbreakers'
    );
  });

  it('rejects age, distance and unknown keys as dealbreakers; ANY alone means none', async () => {
    expect(await errorsFor({ dealbreakers: 'age' })).toContain('dealbreakers');
    expect(await errorsFor({ dealbreakers: 'distance' })).toContain('dealbreakers');
    expect(await errorsFor({ dealbreakers: 'religion' })).toContain('dealbreakers');
    expect(await errorsFor({ dealbreakers: 'ANY' })).toEqual([]);
    expect(await errorsFor({ dealbreakers: 'ANY,height' })).toContain('dealbreakers');
  });

  it('takes the JSON array body of the settings too, and cannabis and runOut', async () => {
    const body = { dealbreakers: ['cannabis', 'verified'], cannabis: ['NEVER'], runOut: true };
    expect(await errorsFor(body)).toEqual([]);
    expect(parse(body)).toMatchObject({ cannabis: ['NEVER'], runOut: true });
    expect(await errorsFor({ cannabis: 'WEEKLY' })).toContain('cannabis');
    expect(await errorsFor({ runOut: 'maybe' })).toContain('runOut');
  });
});

describe('preferences are soft unless they are dealbreakers (T-217)', () => {
  const query: DiscoveryFeedQuery = {
    minAge: 25,
    maxAge: 35,
    maxDistanceKm: 30,
    smoking: ['NEVER'],
    drinking: ['RARELY'],
    minHeightCm: 170,
    verifiedOnly: true,
    cannabis: ['NEVER'],
  };

  it('ranks every active preference that is not a dealbreaker, never age or distance', () => {
    const { filters } = resolve({ ...query, dealbreakers: ['smoking'] });
    expect(filters.flexible).toEqual(['height', 'drinking', 'cannabis', 'verified']);
  });

  it('ANY means no dealbreakers: all preferences soft', () => {
    const { filters } = resolve({ ...query, dealbreakers: ['ANY'] });
    expect(filters.flexible).toEqual(['height', 'smoking', 'drinking', 'cannabis', 'verified']);
  });

  it('keeps the old behaviour (all strict) when dealbreakers is not sent', () => {
    expect(resolve(query).filters.flexible).toBeUndefined();
  });

  it('keeps soft preferences out of the where, and a dealbreaker in it', () => {
    const resolved = resolve({ ...query, dealbreakers: ['smoking', 'verified'] });
    const where = buildFilterWhere(resolved, VIEWER, new Date(2026, 5, 15));
    const flat = JSON.stringify(where);
    expect(flat).toContain('"smoking":{"in":["NEVER"]}');
    expect(flat).toContain('photoVerified');
    expect(flat).not.toContain('"drinking"');
    expect(flat).not.toContain('"cannabis"');
    expect(flat).not.toContain('heightCm');
  });

  it('a soft verified-only does not exclude; a verified dealbreaker does', () => {
    const soft = resolve({ verifiedOnly: true, dealbreakers: ['ANY'] }).filters;
    const strict = resolve({ verifiedOnly: true, dealbreakers: ['verified'] }).filters;
    const unverified = person({ user: { photoVerified: false } });
    expect(matchesPublicFilters(unverified, soft, VIEWER)).toBe(true);
    expect(matchesPublicFilters(unverified, strict, VIEWER)).toBe(false);
  });
});

describe('mutual dealbreakers (T-217)', () => {
  const theirs = (dealbreakers: string[], filters: Record<string, unknown>) => ({
    dealbreakers,
    filters,
  });

  it('passes with no row, no dealbreakers or a dealbreaker whose filter is off', () => {
    expect(meetsTheirDealbreakers(person(), null)).toBe(true);
    expect(meetsTheirDealbreakers(person(), theirs([], { smoking: ['NEVER'] }))).toBe(true);
    expect(meetsTheirDealbreakers(person(), theirs(['smoking'], { smoking: ['ANY'] }))).toBe(true);
    expect(meetsTheirDealbreakers(person(), theirs(['height'], {}))).toBe(true);
  });

  it('works both ways: A may see B only if each meets the other', () => {
    const a = person({ smoking: 'NEVER', heightCm: 180 });
    const b = person({ smoking: 'REGULARLY', heightCm: 165 });
    const aWants = theirs(['smoking'], { smoking: ['NEVER'] });
    const bWants = theirs(['height'], { minHeightCm: 170 });
    // A's dealbreaker excludes B (B smokes), B's excludes A? B wants 170+, A is 180: A meets it
    expect(meetsTheirDealbreakers(b, aWants)).toBe(false);
    expect(meetsTheirDealbreakers(a, bWants)).toBe(true);
    // and the other way round
    expect(meetsTheirDealbreakers(a, theirs(['smoking'], { smoking: ['REGULARLY'] }))).toBe(false);
    expect(meetsTheirDealbreakers(b, bWants)).toBe(false);
  });

  it('excludes an empty field and "Prefer not to say" when the other has a dealbreaker on it', () => {
    const want = theirs(['smoking', 'languages'], { smoking: ['NEVER'], languages: ['nl'] });
    expect(meetsTheirDealbreakers(person({ smoking: null, languages: ['nl'] }), want)).toBe(false);
    expect(
      meetsTheirDealbreakers(person({ smoking: 'PREFER_NOT_TO_SAY', languages: ['nl'] }), want)
    ).toBe(false);
    expect(meetsTheirDealbreakers(person({ smoking: 'NEVER', languages: [] }), want)).toBe(false);
    expect(meetsTheirDealbreakers(person({ smoking: 'NEVER', languages: ['nl'] }), want)).toBe(
      true
    );
    // even when their list names it: PNTS never counts as a match
    const odd = theirs(['smoking'], { smoking: ['PREFER_NOT_TO_SAY', 'NEVER'] });
    expect(meetsTheirDealbreakers(person({ smoking: 'PREFER_NOT_TO_SAY' }), odd)).toBe(false);
  });

  it('checks height ranges and a missing height', () => {
    const want = theirs(['height'], { minHeightCm: 170, maxHeightCm: 190 });
    expect(meetsTheirDealbreakers(person({ heightCm: 175 }), want)).toBe(true);
    expect(meetsTheirDealbreakers(person({ heightCm: 160 }), want)).toBe(false);
    expect(meetsTheirDealbreakers(person({ heightCm: null }), want)).toBe(false);
  });

  it('checks verified only against the viewer', () => {
    const want = theirs(['verified'], { verifiedOnly: true });
    expect(meetsTheirDealbreakers(person({ user: { soulIdVerified: true } }), want)).toBe(true);
    expect(meetsTheirDealbreakers(person({ user: { photoVerified: false } }), want)).toBe(false);
  });

  it('ignores unknown keys and anything past 3', () => {
    expect(
      storedDealbreakers({ dealbreakers: ['age', 'height', 'smoking', 'kids', 'drinking'] })
    ).toEqual(['height', 'smoking', 'kids']);
  });
});

describe('a field the viewer hid is unanswered for their own filters too', () => {
  const query = {
    smoking: ['NEVER'],
    minHeightCm: 170,
    languages: ['nl'],
    dealbreakers: ['smoking', 'height', 'languages'],
  };

  it('strips the filter and its dealbreaker', () => {
    const out = stripUnanswered(
      query,
      person({
        smoking: 'NEVER',
        heightCm: 180,
        languages: ['nl'],
        hiddenFields: ['smoking', 'heightCm'],
      })
    );
    expect(out.smoking).toBeUndefined();
    expect(out.minHeightCm).toBeUndefined();
    expect(out.languages).toEqual(['nl']);
    expect(out.dealbreakers).toEqual(['languages']);
  });

  it('keeps everything the viewer shows', () => {
    const out = stripUnanswered(
      query,
      person({ smoking: 'NEVER', heightCm: 180, languages: ['nl'], hiddenFields: [] })
    );
    expect(out).toEqual(query);
  });

  it('ignores a stored dealbreaker when its owner left the field empty or hid it', () => {
    const want = { dealbreakers: ['smoking'], filters: { smoking: ['NEVER'] } };
    const viewer = person({ smoking: 'REGULARLY' });
    expect(meetsTheirDealbreakers(viewer, want, person({ smoking: 'NEVER' }))).toBe(false);
    expect(meetsTheirDealbreakers(viewer, want, person({ smoking: null }))).toBe(true);
    expect(
      meetsTheirDealbreakers(viewer, want, person({ smoking: 'NEVER', hiddenFields: ['smoking'] }))
    ).toBe(true);
    const tall = { dealbreakers: ['height'], filters: { minHeightCm: 190 } };
    expect(
      meetsTheirDealbreakers(
        person({ heightCm: 170 }),
        tall,
        person({ heightCm: 185, hiddenFields: ['heightCm'] })
      )
    ).toBe(true);
    expect(meetsTheirDealbreakers(person({ heightCm: 170 }), tall, person({ heightCm: 185 }))).toBe(
      false
    );
  });
});

describe('hidden fields count as unset (T-219 with T-217)', () => {
  const theirs = (dealbreakers: string[], filters: Record<string, unknown>) => ({
    dealbreakers,
    filters,
  });

  it('a viewer who hid a field fails the other persons dealbreaker on it', () => {
    const cannabis = theirs(['cannabis'], { cannabis: ['NEVER'] });
    expect(
      meetsTheirDealbreakers(person({ cannabis: 'NEVER', hiddenFields: ['cannabis'] }), cannabis)
    ).toBe(false);
    expect(meetsTheirDealbreakers(person({ cannabis: 'NEVER', hiddenFields: [] }), cannabis)).toBe(
      true
    );
    const height = theirs(['height'], { minHeightCm: 170 });
    expect(
      meetsTheirDealbreakers(person({ heightCm: 180, hiddenFields: ['heightCm'] }), height)
    ).toBe(false);
    expect(
      meetsTheirDealbreakers(person({ heightCm: 180, hiddenFields: ['smoking'] }), height)
    ).toBe(true);
    const langs = theirs(['languages'], { languages: ['nl'] });
    expect(
      meetsTheirDealbreakers(person({ languages: ['nl'], hiddenFields: ['languages'] }), langs)
    ).toBe(false);
  });

  it('a strict cannabis filter only matches candidates who show it', () => {
    const resolved = resolve({ cannabis: ['NEVER'], dealbreakers: ['cannabis'] });
    const flat = JSON.stringify(buildFilterWhere(resolved, VIEWER, new Date(2026, 5, 15)));
    expect(flat).toContain('"NOT":{"hiddenFields":{"has":"cannabis"}}');
    expect(flat).toContain('"cannabis":{"in":["NEVER"]}');
  });

  it('a soft cannabis filter counts a hidden value as a miss and excludes nobody', () => {
    const { filters } = resolve({ cannabis: ['NEVER'], dealbreakers: ['ANY'] });
    expect(
      JSON.stringify(
        buildFilterWhere(resolve({ cannabis: ['NEVER'], dealbreakers: ['ANY'] }), VIEWER)
      )
    ).not.toContain('cannabis');
    const hidden = person({ cannabis: 'NEVER', hiddenFields: ['cannabis'] });
    const shown = person({ cannabis: 'NEVER', hiddenFields: [] });
    expect(flexibleMisses(hidden, filters, VIEWER)).toBe(1);
    expect(flexibleMisses(shown, filters, VIEWER)).toBe(0);
    expect(flexibleMisses(person({ cannabis: 'PREFER_NOT_TO_SAY' }), filters, VIEWER)).toBe(1);
  });
});

describe('run out: widening (T-217)', () => {
  it('widens age by 3 years and distance by 25 %, keeping the caps', () => {
    const { filters } = resolve({ minAge: 25, maxAge: 35, maxDistanceKm: 40, smoking: ['NEVER'] });
    const wide = widenFilters(filters);
    expect(wide).toMatchObject({ minAge: 22, maxAge: 38, maxDistanceKm: 50, widened: true });
    expect(wide.smoking).toEqual(['NEVER']);
    expect(filters.minAge).toBe(25); // a new object
    expect(
      widenFilters(resolve({ minAge: 19, maxAge: 99, maxDistanceKm: 90 }).filters)
    ).toMatchObject({
      minAge: 18,
      maxAge: 100,
      maxDistanceKm: 100,
    });
  });

  it('has nothing to widen without age or a distance limit', () => {
    expect(canWiden(resolve({ smoking: ['NEVER'] }).filters)).toBe(false);
    expect(canWiden(resolve({ maxDistanceKm: 100 }).filters)).toBe(false);
    expect(canWiden(resolve({ minAge: 30 }).filters)).toBe(true);
  });
});

describe('count rounding (T-217)', () => {
  it('puts 0 to 4 in one bucket, rounds up to 5 and caps at 50', () => {
    expect(roundCount(0)).toEqual({ count: null, few: true, capped: false });
    expect(roundCount(1)).toEqual({ count: null, few: true, capped: false });
    expect(roundCount(4)).toEqual({ count: null, few: true, capped: false });
    expect(roundCount(5)).toEqual({ count: 5, capped: false });
    expect(roundCount(6)).toEqual({ count: 10, capped: false });
    expect(roundCount(46)).toEqual({ count: 50, capped: true });
    expect(roundCount(500)).toEqual({ count: 50, capped: true });
  });

  it('rounds the advice gain', () => {
    expect(roundAdds(2)).toBe(5);
    expect(roundAdds(13)).toBe(15);
    expect(roundAdds(118)).toBe(120);
  });
});

describe('stored settings (T-217)', () => {
  it('stores the values, and only dealbreakers that have a value', () => {
    const stored = toStoredSettings({
      minAge: 25,
      smoking: ['NEVER'],
      drinking: ['ANY'],
      dealbreakers: ['smoking', 'drinking', 'height', 'verified'],
      runOut: true,
      flexible: ['age'],
    });
    expect(stored.filters).toEqual({ minAge: 25, smoking: ['NEVER'], drinking: ['ANY'] });
    expect(stored.dealbreakers).toEqual(['smoking']);
    expect(stored.runOut).toBe(true);
  });

  it('keeps height and verified dealbreakers when they have a value', () => {
    const stored = toStoredSettings({
      minHeightCm: 170,
      verifiedOnly: true,
      dealbreakers: ['height', 'verified'],
    });
    expect(stored.dealbreakers).toEqual(['height', 'verified']);
    expect(stored.runOut).toBe(false);
  });
});
