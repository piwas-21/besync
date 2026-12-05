import { serializeFeedParams } from '../../../api/discover';
import { activeFilterCount, draftToOverrides, mergeFilters, moveAge, toggleValue } from '../filters/model';
import type { FilterDraft } from '../filters/types';

const full: FilterDraft = {
  minAge: 18,
  maxAge: 80,
  maxDistanceKm: 100,
  intentions: [],
  languages: [],
  familyPlans: [],
  smoking: [],
  minHeightCm: 140,
  maxHeightCm: 210,
  cannabis: [],
  interests: [],
  lookingFor: [],
  education: [],
  exercise: [],
  drinking: [],
  kids: [],
  starSign: [],
  verifiedOnly: false,
  dealbreakers: [],
  runOut: false,
};

describe('serializeFeedParams', () => {
  it('sends nothing when nothing is set', () => {
    expect(serializeFeedParams()).toEqual({});
    expect(serializeFeedParams({})).toEqual({});
    expect(serializeFeedParams({ intentions: [] })).toEqual({});
  });

  it('sends only the set overrides, lists as comma-separated text', () => {
    expect(
      serializeFeedParams({
        minAge: 25,
        maxDistanceKm: 30,
        intentions: ['LONG_TERM', 'LONG_TERM_PARTNER'],
        languages: ['nl', 'en'],
      }),
    ).toEqual({ minAge: 25, maxDistanceKm: 30, intentions: 'LONG_TERM,LONG_TERM_PARTNER', languages: 'nl,en' });
  });

  it('passes ANY through to turn a list filter off', () => {
    expect(serializeFeedParams({ smoking: ['ANY'] })).toEqual({ smoking: 'ANY' });
  });
});

describe('mergeFilters', () => {
  it('uses the server answer over the overrides', () => {
    const view = mergeFilters(
      { minAge: 30 },
      { minAge: 22, maxAge: 40, smoking: ['NEVER'], sources: { minAge: 'query', maxAge: 'query', smoking: 'query' } },
    );
    expect(view.draft).toMatchObject({ minAge: 22, maxAge: 40, smoking: ['NEVER'], maxDistanceKm: 100 });
    expect(view.distanceUnavailable).toBe(false);
  });

  it('falls back to the overrides before the first answer or on an older server', () => {
    const view = mergeFilters({ maxDistanceKm: 20, intentions: ['ANY'] });
    expect(view.draft.maxDistanceKm).toBe(20);
    expect(view.draft.intentions).toEqual([]);
  });

  it('carries distanceUnavailable', () => {
    expect(mergeFilters({}, { sources: {}, distanceUnavailable: true }).distanceUnavailable).toBe(true);
  });
});

describe('activeFilterCount', () => {
  it('counts the full range and "No limit" as no filter', () => {
    expect(activeFilterCount(mergeFilters({}))).toBe(0);
  });

  it('counts age once, distance, and each non-empty list', () => {
    const view = mergeFilters(
      {},
      { minAge: 25, maxAge: 35, maxDistanceKm: 10, intentions: ['CASUAL'], languages: ['nl'], sources: {} },
    );
    expect(activeFilterCount(view)).toBe(4);
  });

  it('does not count a distance the server could not apply', () => {
    const view = mergeFilters({}, { maxDistanceKm: 10, distanceUnavailable: true, sources: {} });
    expect(activeFilterCount(view)).toBe(0);
  });
});

describe('draftToOverrides', () => {
  /** What a migrated Vault looks like in the saved settings (T-222): plain filters of the person's own. */
  const migrated = { minAge: 25, maxAge: 40, intentions: ['LONG_TERM'], dealbreakers: ['intentions'] };
  const migratedView = mergeFilters(migrated, { ...migrated, sources: { minAge: 'query', maxAge: 'query', intentions: 'query' } });

  it('keeps an untouched value as it was', () => {
    expect(draftToOverrides(migrated, migratedView, migratedView.draft)).toEqual(migrated);
  });

  it('stores only the field that changed', () => {
    expect(draftToOverrides(migrated, migratedView, { ...migratedView.draft, maxAge: 45 })).toEqual({ ...migrated, maxAge: 45 });
  });

  it('clearing a list drops it: there is no Vault underneath to override, so no ANY is sent', () => {
    expect(draftToOverrides(migrated, migratedView, { ...migratedView.draft, intentions: [], dealbreakers: [] })).toEqual({
      minAge: 25,
      maxAge: 40,
    });
  });

  it('opening the age fully drops both bounds', () => {
    expect(draftToOverrides(migrated, migratedView, { ...migratedView.draft, minAge: 18, maxAge: 80 })).toEqual({
      intentions: ['LONG_TERM'],
      dealbreakers: ['intentions'],
    });
  });

  it('drops an override that is back at "no filter"', () => {
    const view = mergeFilters({ languages: ['nl'], maxDistanceKm: 20 });
    expect(draftToOverrides({ languages: ['nl'], maxDistanceKm: 20 }, view, { ...view.draft, languages: [], maxDistanceKm: 100 })).toEqual(
      {},
    );
  });

  it('"80+" sends no maxAge and "100+ km" sends no maxDistanceKm', () => {
    const view = mergeFilters({});
    expect(draftToOverrides({}, view, { ...view.draft, maxAge: 80, maxDistanceKm: 100 })).toEqual({});
    // moved away and back again in one session: still nothing on the wire
    const moved = draftToOverrides({}, view, { ...view.draft, maxAge: 40, maxDistanceKm: 20 });
    expect(moved).toEqual({ maxAge: 40, maxDistanceKm: 20 });
    expect(serializeFeedParams(draftToOverrides({}, view, { ...view.draft, maxAge: 80 }))).toEqual({});
  });

  it('"80+" after the person\'s own earlier upper age drops it, so Reset has nothing left', () => {
    const earlier = mergeFilters({ maxAge: 40 });
    expect(draftToOverrides({ maxAge: 40 }, earlier, { ...earlier.draft, maxAge: 80 })).toEqual({});
  });

  it('a stored upper age of 81 to 99 shows "80+" but its cap is cleared on apply, untouched or not', () => {
    const own = mergeFilters({ maxAge: 90 });
    expect(own.draft.maxAge).toBe(80);
    expect(draftToOverrides({ maxAge: 90 }, own, own.draft)).toEqual({});
    // 100 is already "no cap" on the server: nothing to clear
    const open = mergeFilters({ maxAge: 100 });
    expect(draftToOverrides({ maxAge: 100 }, open, open.draft)).toEqual({ maxAge: 100 });
  });

  it('reads a server or stored upper age above the slider end (up to 100) as "80+"', () => {
    const view = mergeFilters({}, { minAge: 90, maxAge: 100, sources: {} });
    expect(view.draft).toMatchObject({ minAge: 80, maxAge: 80 });
    expect(activeFilterCount(mergeFilters({}, { maxAge: 100, sources: {} }))).toBe(0);
  });

  it('never sends ANY any more, however a list was cleared', () => {
    const previous = { intentions: ['CASUAL'], smoking: ['NEVER'] };
    const view = mergeFilters(previous, { ...previous, sources: { intentions: 'query', smoking: 'query' } });
    const sent = draftToOverrides(previous, view, { ...view.draft, intentions: [], smoking: [] });
    expect(sent).toEqual({});
    expect(JSON.stringify(sent)).not.toContain('ANY');
  });

  it('still reads an ANY an older build saved as "no filter"', () => {
    expect(mergeFilters({ smoking: ['ANY'] }).draft.smoking).toEqual([]);
  });

  it('keeps a paused dealbreaker only when it was saved before', () => {
    const previous = { languages: ['nl'] };
    const view = mergeFilters(previous);
    expect(draftToOverrides(previous, view, view.draft, ['languages'])).toEqual({ languages: ['nl'], dealbreakers: [] });
    const saved = { languages: ['nl'], dealbreakers: ['languages'] };
    expect(draftToOverrides(saved, mergeFilters({ languages: ['nl'] }), view.draft, ['languages'])).toEqual(saved);
  });

  it('updates a changed key in place, appends a new one and puts the dealbreaker list after the filters', () => {
    const previous = { runOut: true, maxAge: 40, dealbreakers: ['languages'], languages: ['nl'], minAge: 20 };
    const view = mergeFilters(previous);
    const next = draftToOverrides(previous, view, {
      ...view.draft,
      maxAge: 50,
      minAge: 18,
      smoking: ['NEVER'],
      verifiedOnly: true,
      minHeightCm: 150,
      runOut: true,
    });
    expect(Object.keys(next)).toEqual([
      'runOut',
      'maxAge',
      'languages',
      'minHeightCm',
      'smoking',
      'verifiedOnly',
      'dealbreakers',
    ]);
    expect(next).toEqual({
      runOut: true,
      maxAge: 50,
      languages: ['nl'],
      minHeightCm: 150,
      smoking: ['NEVER'],
      verifiedOnly: true,
      dealbreakers: ['languages'],
    });
  });

  it('drops verifiedOnly and runOut when switched off', () => {
    const previous = { verifiedOnly: true, runOut: true };
    const view = mergeFilters(previous);
    expect(draftToOverrides(previous, view, { ...view.draft, verifiedOnly: false, runOut: false })).toEqual({});
  });

  it('does not mutate the previous overrides', () => {
    const previous = { languages: ['nl'] };
    draftToOverrides(previous, mergeFilters(previous), { ...full, languages: ['en'] });
    expect(previous).toEqual({ languages: ['nl'] });
  });
});

describe('draft helpers', () => {
  it('moves the other age bound along so min never passes max', () => {
    expect(moveAge({ ...full, minAge: 30, maxAge: 40 }, 'min', 50)).toMatchObject({ minAge: 50, maxAge: 50 });
    expect(moveAge({ ...full, minAge: 30, maxAge: 40 }, 'max', 20)).toMatchObject({ minAge: 20, maxAge: 20 });
    expect(moveAge(full, 'min', 5).minAge).toBe(18);
    expect(moveAge(full, 'max', 400).maxAge).toBe(80);
  });

  it('toggles a value without mutating the list', () => {
    const list = ['a'];
    expect(toggleValue(list, 'b')).toEqual(['a', 'b']);
    expect(toggleValue(list, 'a')).toEqual([]);
    expect(list).toEqual(['a']);
  });
});
