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
  it('uses the server answer, with its sources, over the overrides', () => {
    const view = mergeFilters(
      { minAge: 30 },
      { minAge: 22, maxAge: 40, smoking: ['NEVER'], sources: { minAge: 'vault', maxAge: 'vault', smoking: 'query' } },
    );
    expect(view.draft).toMatchObject({ minAge: 22, maxAge: 40, smoking: ['NEVER'], maxDistanceKm: 100 });
    expect(view.sources).toEqual({ minAge: 'vault', maxAge: 'vault', smoking: 'query' });
    expect(view.distanceUnavailable).toBe(false);
  });

  it('falls back to the overrides before the first answer or on an older server', () => {
    const view = mergeFilters({ maxDistanceKm: 20, intentions: ['ANY'] });
    expect(view.draft.maxDistanceKm).toBe(20);
    expect(view.draft.intentions).toEqual([]);
    expect(view.sources).toEqual({ maxDistanceKm: 'query', intentions: 'query' });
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
  const vaultView = mergeFilters(
    {},
    { minAge: 25, maxAge: 40, intentions: ['LONG_TERM'], sources: { minAge: 'vault', maxAge: 'vault', intentions: 'vault' } },
  );

  it('keeps an untouched Vault value out of the overrides', () => {
    expect(draftToOverrides({}, vaultView, vaultView.draft)).toEqual({});
  });

  it('stores only the field that changed', () => {
    expect(draftToOverrides({}, vaultView, { ...vaultView.draft, maxAge: 45 })).toEqual({ maxAge: 45 });
  });

  it('clearing a Vault list sends ANY so it overrides the Vault', () => {
    expect(draftToOverrides({}, vaultView, { ...vaultView.draft, intentions: [] })).toEqual({ intentions: ['ANY'], dealbreakers: [] });
  });

  it('opening a Vault age fully sends the full range (it must override the Vault)', () => {
    expect(draftToOverrides({}, vaultView, { ...vaultView.draft, minAge: 18, maxAge: 80 })).toEqual({
      minAge: 18,
      maxAge: 100,
    });
  });

  it('drops an override that is back at "no filter" when the Vault has nothing there', () => {
    const view = mergeFilters({ languages: ['nl'], maxDistanceKm: 20 });
    expect(draftToOverrides({ languages: ['nl'], maxDistanceKm: 20 }, view, { ...view.draft, languages: [], maxDistanceKm: 100 })).toEqual(
      {},
    );
  });

  it('sends the neutral age explicitly when the person moves back, so the Vault value does not return', () => {
    // Vault minAge 25; the person had overridden it to 30 (source now "query"), and goes back to 18.
    const previous = { minAge: 30 };
    const view = mergeFilters(previous, { minAge: 30, sources: { minAge: 'query' } });
    expect(draftToOverrides(previous, view, { ...view.draft, minAge: 18 })).toEqual({ minAge: 18 });
    const wide = mergeFilters({ maxAge: 40 }, { maxAge: 40, sources: { maxAge: 'query' } });
    expect(draftToOverrides({ maxAge: 40 }, wide, { ...wide.draft, maxAge: 80 })).toEqual({});
  });

  it('"80+" sends no maxAge and "100+ km" sends no maxDistanceKm', () => {
    const view = mergeFilters({});
    expect(draftToOverrides({}, view, { ...view.draft, maxAge: 80, maxDistanceKm: 100 })).toEqual({});
    // moved away and back again in one session: still nothing on the wire
    const moved = draftToOverrides({}, view, { ...view.draft, maxAge: 40, maxDistanceKm: 20 });
    expect(moved).toEqual({ maxAge: 40, maxDistanceKm: 20 });
    expect(serializeFeedParams(draftToOverrides({}, view, { ...view.draft, maxAge: 80 }))).toEqual({});
  });

  it('"80+" still overrides an upper age that the Vault holds', () => {
    const vault = mergeFilters({}, { maxAge: 50, sources: { maxAge: 'vault' } });
    expect(draftToOverrides({}, vault, { ...vault.draft, maxAge: 80 })).toEqual({ maxAge: 100 });
  });

  it('"80+" after the person\'s own earlier override (no Vault value) drops it, so Reset has nothing left', () => {
    const earlier = mergeFilters({ maxAge: 40 });
    expect(draftToOverrides({ maxAge: 40 }, earlier, { ...earlier.draft, maxAge: 80 })).toEqual({});
  });

  it('a stored or Vault upper age of 81 to 99 shows "80+" but its cap is cleared on apply, untouched or not', () => {
    const own = mergeFilters({ maxAge: 90 });
    expect(own.draft.maxAge).toBe(80);
    expect(draftToOverrides({ maxAge: 90 }, own, own.draft)).toEqual({});
    const vault = mergeFilters({}, { maxAge: 90, sources: { maxAge: 'vault' } });
    expect(draftToOverrides({}, vault, vault.draft)).toEqual({ maxAge: 100 });
    // 100 is already "no cap" on the server: nothing to clear
    const open = mergeFilters({ maxAge: 100 });
    expect(draftToOverrides({ maxAge: 100 }, open, open.draft)).toEqual({ maxAge: 100 });
  });

  it('reads a server or stored upper age above the slider end (up to 100) as "80+"', () => {
    const view = mergeFilters({}, { minAge: 90, maxAge: 100, sources: {} });
    expect(view.draft).toMatchObject({ minAge: 80, maxAge: 80 });
    expect(activeFilterCount(mergeFilters({}, { maxAge: 100, sources: {} }))).toBe(0);
  });

  it('drops the override (no sticky ANY) when the intention or smoking choice the person made is cleared', () => {
    const previous = { intentions: ['CASUAL'], smoking: ['NEVER'] };
    const view = mergeFilters(previous, { ...previous, sources: { intentions: 'query', smoking: 'query' } });
    const none = { intentions: false, smoking: false };
    expect(draftToOverrides(previous, view, { ...view.draft, intentions: [], smoking: [] }, none)).toEqual({});
  });

  it('sends ANY when the own value sits over a real Vault value (the server would fall back to it)', () => {
    const previous = { intentions: ['CASUAL'], smoking: ['NEVER'] };
    const view = mergeFilters(previous, { ...previous, sources: { intentions: 'query', smoking: 'query' } });
    const cleared = { ...view.draft, intentions: [], smoking: [] };
    expect(draftToOverrides(previous, view, cleared, { intentions: true, smoking: true })).toEqual({
      intentions: ['ANY'],
      smoking: ['ANY'],
    });
    expect(draftToOverrides(previous, view, cleared, { intentions: true, smoking: false })).toEqual({
      intentions: ['ANY'],
    });
  });

  it('sends ANY when the Vault state is unknown (safe: the person asked for no filter)', () => {
    const previous = { smoking: ['NEVER'] };
    const view = mergeFilters(previous, { ...previous, sources: { smoking: 'query' } });
    expect(draftToOverrides(previous, view, { ...view.draft, smoking: [] }, null)).toEqual({ smoking: ['ANY'] });
  });

  it('clears an offline (older server) override without ANY', () => {
    const previous = { intentions: ['CASUAL'] };
    const view = mergeFilters(previous);
    expect(draftToOverrides(previous, view, { ...view.draft, intentions: [] }, { intentions: false, smoking: false })).toEqual({});
  });

  it('sends ANY for smoking only while the Vault supplies it, and keeps other overrides', () => {
    const view = mergeFilters({ languages: ['nl'] }, { languages: ['nl'], smoking: ['NEVER'], sources: { languages: 'query', smoking: 'vault' } });
    expect(draftToOverrides({ languages: ['nl'] }, view, { ...view.draft, smoking: [] })).toEqual({
      languages: ['nl'],
      smoking: ['ANY'],
      dealbreakers: [],
    });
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
