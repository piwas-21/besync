import type { FeedFiltersView } from '../../../api/discover';
import { serializeFeedParams } from '../../../api/discover';
import { valueFromDrag } from '../../../design/components/RangeSlider';
import { answeredPrefs, filterIcon, hiddenPrefs, prefSummary } from '../filters/filterFields';
import { applyLabel } from '../filters/DiscoverFilterSheet';
import {
  activeFilterCount,
  clearPref,
  draftToOverrides,
  mergeFilters,
  moveHeight,
  toggleDealbreaker,
} from '../filters/model';
import { sanitizeOverrides } from '../filters/storage';

jest.mock('../../profileDetails/useProfileOptions', () => ({
  useProfileOptions: () => jest.requireActual('../../profileDetails/bundledOptions').BUNDLED_PROFILE_OPTIONS,
}));
jest.mock('../../../api/profile', () => ({ profileApi: { getMyProfile: jest.fn() } }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en', measurementSystem: 'metric' }],
  getCalendars: () => [{ timeZone: 'Europe/Amsterdam' }],
}));

const OPTIONS = jest.requireActual('../../profileDetails/bundledOptions').BUNDLED_PROFILE_OPTIONS;

describe('serializeFeedParams (T-217)', () => {
  it('sends dealbreakers as a list, and an explicit empty list as ANY (preferences soft)', () => {
    expect(serializeFeedParams({ smoking: ['NEVER'], dealbreakers: ['smoking', 'height'] })).toEqual({
      smoking: 'NEVER',
      dealbreakers: 'smoking,height',
    });
    expect(serializeFeedParams({ smoking: ['NEVER'], dealbreakers: [] })).toEqual({
      smoking: 'NEVER',
      dealbreakers: 'ANY',
    });
  });

  it('sends nothing for no dealbreaker list, and runOut only when on', () => {
    expect(serializeFeedParams({ verifiedOnly: false, runOut: false })).toEqual({});
    expect(serializeFeedParams({ runOut: true, cannabis: ['NEVER'] })).toEqual({ runOut: 'true', cannabis: 'NEVER' });
  });
});

describe('mergeFilters (T-217)', () => {
  it("takes the person's own dealbreakers, only for preferences that are set", () => {
    const view = mergeFilters({ smoking: ['NEVER'], dealbreakers: ['smoking', 'height'], runOut: true });
    expect(view.draft.dealbreakers).toEqual(['smoking']);
    expect(view.draft.runOut).toBe(true);
  });

  it('shows no dealbreaker until the saved settings name one (a migrated Vault arrives as such a list)', () => {
    const server: FeedFiltersView = { smoking: ['NEVER'], intentions: ['LONG_TERM'], sources: { smoking: 'query', intentions: 'query' } };
    expect(mergeFilters({}, server).draft.dealbreakers).toEqual([]);
    expect(mergeFilters({ dealbreakers: ['intentions', 'smoking'] }, server).draft.dealbreakers).toEqual(['intentions', 'smoking']);
  });

  it('counts each set preference once, with height and verified', () => {
    const view = mergeFilters({ minHeightCm: 170, verifiedOnly: true, starSign: ['LEO'], cannabis: ['NEVER'], minAge: 30 });
    expect(activeFilterCount(view)).toBe(5);
  });
});

describe('dealbreaker helpers (T-217)', () => {
  const base = mergeFilters({}).draft;

  it('toggles a dealbreaker without mutating, and refuses a fourth', () => {
    const one = toggleDealbreaker(base, 'smoking');
    expect(one.dealbreakers).toEqual(['smoking']);
    expect(base.dealbreakers).toEqual([]);
    const three = { ...base, dealbreakers: ['smoking', 'kids', 'height'] as const };
    expect(toggleDealbreaker(three, 'drinking')).toBe(three);
    expect(toggleDealbreaker(three, 'kids').dealbreakers).toEqual(['smoking', 'height']);
  });

  it('clearing a preference opens it to all and drops its dealbreaker', () => {
    const draft = { ...base, minHeightCm: 170, dealbreakers: ['height', 'smoking'] as const };
    const cleared = clearPref(draft, 'height');
    expect(cleared.minHeightCm).toBe(140);
    expect(cleared.dealbreakers).toEqual(['smoking']);
    expect(clearPref({ ...base, verifiedOnly: true }, 'verified').verifiedOnly).toBe(false);
    expect(clearPref({ ...base, cannabis: ['NEVER'] }, 'cannabis').cannabis).toEqual([]);
  });

  it('moves the height bounds without crossing and clamps to the slider ends', () => {
    expect(moveHeight({ ...base, minHeightCm: 160, maxHeightCm: 170 }, 'min', 190)).toMatchObject({
      minHeightCm: 190,
      maxHeightCm: 190,
    });
    expect(moveHeight(base, 'max', 999).maxHeightCm).toBe(210);
  });
});

describe('draftToOverrides (T-217)', () => {
  const base = mergeFilters({});

  it('always sends an explicit dealbreaker list once a preference is set, and runOut when on', () => {
    const draft = { ...base.draft, drinking: ['RARELY'], runOut: true };
    expect(draftToOverrides({}, base, draft)).toEqual({ drinking: ['RARELY'], dealbreakers: [], runOut: true });
    const strict = { ...draft, dealbreakers: ['drinking'] as const };
    expect(draftToOverrides({}, base, strict).dealbreakers).toEqual(['drinking']);
  });

  it('drops everything back at "no filter"', () => {
    const previous = { minHeightCm: 165, verifiedOnly: true, runOut: true };
    const view = mergeFilters(previous, { ...previous, sources: {} });
    const cleared = { ...view.draft, minHeightCm: 140, verifiedOnly: false, runOut: false };
    expect(draftToOverrides(previous, view, cleared)).toEqual({});
  });

  it('forgets a dealbreaker whose preference is no longer set', () => {
    const previous = { starSign: ['LEO'], dealbreakers: ['starSign'] };
    const view = mergeFilters(previous);
    const out = draftToOverrides(previous, view, { ...view.draft, starSign: [] });
    expect(out).toEqual({});
  });
});

describe('sanitizeOverrides and the move from the old build (T-217)', () => {
  it('turns the first three strict preferences into dealbreakers and the rest soft', () => {
    const out = sanitizeOverrides({
      minAge: 30,
      languages: ['nl'],
      smoking: ['NEVER'],
      drinking: ['RARELY'],
      kids: ['NONE'],
      interests: ['hiking'],
      flexible: ['kids'],
    });
    // intentions has no value; kids is soft; languages, smoking, drinking fill the three
    expect(out.dealbreakers).toEqual(['languages', 'drinking', 'smoking']);
    expect(out.interests).toEqual(['hiking']); // kept, never dropped
    expect(out).not.toHaveProperty('flexible');
  });

  it('keeps its own list, only for set preferences, and the run-out flag', () => {
    expect(sanitizeOverrides({ cannabis: ['NEVER'], dealbreakers: ['cannabis', 'height'], runOut: true })).toEqual({
      cannabis: ['NEVER'],
      dealbreakers: ['cannabis'],
      runOut: true,
    });
  });

  it('keeps stored interests and qualities, and the list limits', () => {
    const out = sanitizeOverrides({ interests: ['hiking'], lookingFor: ['kindness'] });
    expect(out).toMatchObject({ interests: ['hiking'], lookingFor: ['kindness'] });
    // Interests have a row since T-228: a stored value can be a dealbreaker like any other
    expect(out.dealbreakers).toEqual(['lookingFor', 'interests']);
  });

  it('is empty for nothing, and drops a reversed height range', () => {
    expect(sanitizeOverrides({})).toEqual({});
    expect(sanitizeOverrides({ minHeightCm: 190, maxHeightCm: 170, verifiedOnly: false })).toEqual({});
  });
});

describe('rows and the fairness rule (T-217)', () => {
  const draft = mergeFilters({ smoking: ['NEVER', 'SOCIALLY'], minHeightCm: 170, verifiedOnly: true }).draft;

  it('summarises a set row and leaves an open one empty', () => {
    expect(prefSummary('smoking', draft, OPTIONS)).toBe('Non-smoker, Smokes socially');
    expect(prefSummary('height', draft, OPTIONS)).toBe('From 170 cm');
    expect(prefSummary('verified', draft, OPTIONS)).toBe('Verified only');
    expect(prefSummary('drinking', draft, OPTIONS)).toBeNull();
  });

  it('offers a preference only when the person answered that field themselves', () => {
    const set = answeredPrefs({
      heightCm: 180,
      smoking: 'NEVER',
      drinking: 'PREFER_NOT_TO_SAY',
      kidsWants: null,
      languages: ['nl'],
    } as never);
    expect(set.has('height')).toBe(true);
    expect(set.has('smoking')).toBe(true);
    expect(set.has('languages')).toBe(true);
    expect(set.has('drinking')).toBe(false);
    expect(set.has('familyPlans')).toBe(false);
    expect(set.has('cannabis')).toBe(false);
    expect(set.has('lookingFor')).toBe(false);
    // not profile fields: always offered
    expect(set.has('intentions')).toBe(true);
    expect(set.has('verified')).toBe(true);
  });
});

it('gives Qualities they value its own literal icon', () => {
  expect(filterIcon('lookingFor')).toBe('values');
});

describe('a hidden field is not an answer for your own filters (T-217)', () => {
  const profile = {
    heightCm: 180,
    smoking: 'NEVER',
    kidsWants: 'WANTS',
    cannabis: 'NEVER',
    hiddenFields: ['heightCm', 'smoking', 'kidsWants'],
  } as never;

  it('closes the row of a hidden field and says it is hidden, not empty', () => {
    const answered = answeredPrefs(profile);
    for (const key of ['height', 'smoking', 'familyPlans'] as const) expect(answered.has(key)).toBe(false);
    expect(answered.has('cannabis')).toBe(true);
    expect([...hiddenPrefs(profile)].sort()).toEqual(['familyPlans', 'height', 'smoking']);
    // an unanswered field is "add", not "hidden"
    expect(hiddenPrefs({ hiddenFields: ['drinking'] } as never).has('drinking')).toBe(false);
  });
});

describe('count button label (T-217)', () => {
  it('says "Show people" while loading or on error, and the count when known', () => {
    expect(applyLabel({ status: 'loading' })).toBe('Show people');
    expect(applyLabel({ status: 'error' })).toBe('Show people');
    expect(applyLabel({ status: 'ok', count: { count: 25, capped: false } })).toBe('Show 25 people');
    expect(applyLabel({ status: 'ok', count: { count: null, few: true, capped: false } })).toBe(
      'See who matches',
    );
    expect(applyLabel({ status: 'ok', count: { count: 50, capped: true } })).toBe('Show 50+ people');
  });
});

describe('valueFromDrag', () => {
  it('maps finger travel to a snapped value inside the range', () => {
    expect(valueFromDrag(50, 100, 200, 0, 100, 1)).toBe(100);
    expect(valueFromDrag(10, -500, 200, 0, 100, 1)).toBe(0);
  });
});
