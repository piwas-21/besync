import { serializeFeedParams } from '../../../api/discover';
import { valueFromDrag } from '../../../design/components/RangeSlider';
import { activeFilterCount, clearFilter, draftToOverrides, mergeFilters, moveHeight, toggleFlexible } from '../filters/model';
import { sanitizeOverrides } from '../filters/storage';

describe('serializeFeedParams (T-208)', () => {
  it('sends the new filters, verified as "true" and flexible as a list', () => {
    expect(
      serializeFeedParams({
        minHeightCm: 165,
        maxHeightCm: 190,
        interests: ['hiking', 'yoga'],
        education: ['MASTERS'],
        kids: ['NONE'],
        starSign: ['LEO'],
        verifiedOnly: true,
        flexible: ['age', 'interests'],
      }),
    ).toEqual({
      minHeightCm: 165,
      maxHeightCm: 190,
      interests: 'hiking,yoga',
      education: 'MASTERS',
      kids: 'NONE',
      starSign: 'LEO',
      verifiedOnly: 'true',
      flexible: 'age,interests',
    });
  });

  it('sends nothing for verifiedOnly false or an empty flexible list', () => {
    expect(serializeFeedParams({ verifiedOnly: false, flexible: [] })).toEqual({});
  });
});

describe('mergeFilters and activeFilterCount (T-208)', () => {
  it('reads the new filters from the server answer', () => {
    const view = mergeFilters(
      {},
      { minHeightCm: 170, interests: ['hiking'], verifiedOnly: true, flexible: ['interests', 'age', 'nope'], sources: {} },
    );
    expect(view.draft).toMatchObject({ minHeightCm: 170, maxHeightCm: 210, interests: ['hiking'], verifiedOnly: true });
    // "age" has no filter in this answer, so it is not kept; unknown keys are dropped
    expect(view.draft.flexible).toEqual(['interests']);
  });

  it('counts height, verified and each new list once', () => {
    const view = mergeFilters(
      {},
      { minHeightCm: 170, verifiedOnly: true, interests: ['hiking'], starSign: ['LEO'], minAge: 30, sources: {} },
    );
    expect(activeFilterCount(view)).toBe(5);
  });

  it('does not count a full height range, and flexible does not change the count', () => {
    expect(activeFilterCount(mergeFilters({ minHeightCm: 140, maxHeightCm: 210 }))).toBe(0);
    const soft = mergeFilters({}, { minAge: 30, flexible: ['age'], sources: {} });
    expect(activeFilterCount(soft)).toBe(1);
  });
});

describe('draftToOverrides (T-208)', () => {
  const base = mergeFilters({});

  it('stores height, verified, new lists and flexible only when changed', () => {
    const draft = {
      ...base.draft,
      minHeightCm: 165,
      verifiedOnly: true,
      interests: ['yoga'],
      minAge: 30,
      flexible: ['age', 'interests'] as const,
    };
    expect(draftToOverrides({}, base, draft)).toEqual({
      minHeightCm: 165,
      verifiedOnly: true,
      interests: ['yoga'],
      minAge: 30,
      flexible: ['age', 'interests'],
    });
  });

  it('drops height, verified and lists back at "no filter" without sending ANY', () => {
    const previous = { minHeightCm: 165, verifiedOnly: true, interests: ['yoga'], flexible: ['interests'] };
    const view = mergeFilters(previous, { ...previous, sources: {} });
    const cleared = { ...view.draft, minHeightCm: 140, verifiedOnly: false, interests: [] };
    expect(draftToOverrides(previous, view, cleared)).toEqual({});
  });

  it('forgets flexible keys whose filter is no longer set', () => {
    const previous = { minAge: 30, flexible: ['age'] };
    const view = mergeFilters(previous, { ...previous, sources: {} });
    expect(draftToOverrides(previous, view, { ...view.draft, minAge: 18 })).toEqual({ minAge: 18 });
  });
});

describe('draft helpers (T-208)', () => {
  const base = mergeFilters({}).draft;

  it('moves the height bounds without crossing and clamps to the slider ends', () => {
    expect(moveHeight({ ...base, minHeightCm: 160, maxHeightCm: 170 }, 'min', 190)).toMatchObject({
      minHeightCm: 190,
      maxHeightCm: 190,
    });
    expect(moveHeight(base, 'max', 999).maxHeightCm).toBe(210);
    expect(moveHeight(base, 'min', 5).minHeightCm).toBe(140);
  });

  it('toggles flexible without mutating, and clearing a filter makes it strict again', () => {
    const list = ['age'] as const;
    expect(toggleFlexible(list, 'height')).toEqual(['age', 'height']);
    expect(toggleFlexible(list, 'age')).toEqual([]);
    expect(list).toEqual(['age']);
    const cleared = clearFilter({ ...base, minHeightCm: 170, flexible: ['height', 'age'] }, 'height');
    expect(cleared.minHeightCm).toBe(140);
    expect(cleared.flexible).toEqual(['age']);
    expect(clearFilter({ ...base, interests: ['yoga'] }, 'interests').interests).toEqual([]);
  });
});

describe('sanitizeOverrides (T-208)', () => {
  it('keeps well-formed new values and drops the rest', () => {
    expect(
      sanitizeOverrides({
        minHeightCm: 160,
        maxHeightCm: 300,
        verifiedOnly: true,
        interests: ['hiking', 5, ''],
        flexible: ['age', 'religion', 'height'],
      }),
    ).toEqual({ minHeightCm: 160, verifiedOnly: true, interests: ['hiking'], flexible: ['age', 'height'] });
  });

  it('drops a reversed height range, a false verified flag and caps lists', () => {
    expect(sanitizeOverrides({ minHeightCm: 190, maxHeightCm: 170, verifiedOnly: false })).toEqual({});
    const many = Array.from({ length: 20 }, (_, i) => `k${i}`);
    expect((sanitizeOverrides({ interests: many }).interests ?? []).length).toBe(8);
  });
});

describe('valueFromDrag', () => {
  it('maps finger travel to a snapped value inside the range', () => {
    expect(valueFromDrag(50, 100, 200, 0, 100, 1)).toBe(100);
    expect(valueFromDrag(50, 40, 200, 0, 100, 5)).toBe(70);
    expect(valueFromDrag(10, -500, 200, 0, 100, 1)).toBe(0);
    expect(valueFromDrag(33, 10, 0, 0, 100, 1)).toBe(33);
  });
});
