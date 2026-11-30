import type { CompletenessData, CompletenessKey } from '../../../api/profile';
import { DISMISS_MS, editTargetFor, isDismissed, percentOf, pickNudgeItem } from '../model';

const KEY_FIELDS: CompletenessKey[] = ['familyPlans', 'interests', 'lookingFor', 'languages'];
const ORDER: CompletenessKey[] = [
  'photos', 'prompts', 'bio', 'familyPlans', 'interests', 'lookingFor', 'languages', 'height', 'job', 'education', 'lifestyle',
];

const build = (missing: CompletenessKey[], score = 50): CompletenessData => ({
  score,
  items: ORDER.map((key) => ({ key, done: !missing.includes(key), weight: 5, keyField: KEY_FIELDS.includes(key) })),
});

const NOW = 1_800_000_000_000;

describe('pickNudgeItem', () => {
  it('returns the first missing key field in server order', () => {
    expect(pickNudgeItem(build(['photos', 'languages', 'interests']), {}, NOW)?.key).toBe('interests');
  });

  it('ignores missing items that are not key fields', () => {
    expect(pickNudgeItem(build(['photos', 'bio', 'height', 'job', 'lifestyle']), {}, NOW)).toBeNull();
  });

  it('returns null without data or when everything is done', () => {
    expect(pickNudgeItem(null, {}, NOW)).toBeNull();
    expect(pickNudgeItem(undefined, {}, NOW)).toBeNull();
    expect(pickNudgeItem(build([], 100), {}, NOW)).toBeNull();
  });

  it('skips a dismissed item and falls to the next missing key field', () => {
    const data = build(['familyPlans', 'languages']);
    expect(pickNudgeItem(data, { familyPlans: NOW - 1000 }, NOW)?.key).toBe('languages');
  });

  it('shows nothing when every missing key field is dismissed', () => {
    expect(pickNudgeItem(build(['lookingFor']), { lookingFor: NOW - 1000 }, NOW)).toBeNull();
  });
});

describe('isDismissed', () => {
  it('hides for 7 days, then shows again', () => {
    expect(isDismissed({ interests: NOW - DISMISS_MS + 1 }, 'interests', NOW)).toBe(true);
    expect(isDismissed({ interests: NOW - DISMISS_MS }, 'interests', NOW)).toBe(false);
  });

  it('treats a missing, future or invalid timestamp as not dismissed', () => {
    expect(isDismissed({}, 'interests', NOW)).toBe(false);
    expect(isDismissed({ interests: NOW + 5000 }, 'interests', NOW)).toBe(false);
    expect(isDismissed({ interests: Number.NaN }, 'interests', NOW)).toBe(false);
  });

  it('only affects the dismissed item', () => {
    expect(isDismissed({ interests: NOW }, 'languages', NOW)).toBe(false);
  });
});

describe('editTargetFor', () => {
  it('routes to existing edit screens', () => {
    expect(editTargetFor('photos')).toEqual({ screen: 'EditProfile', params: { mode: 'edit' } });
    expect(editTargetFor('bio').screen).toBe('EditProfile');
    expect(editTargetFor('prompts').screen).toBe('EditPrompts');
    for (const key of ['familyPlans', 'interests', 'lookingFor', 'languages', 'height', 'job', 'education', 'lifestyle'] as const) {
      expect(editTargetFor(key).screen).toBe('DetailsEdit');
    }
  });

  it('passes the details section of each checklist item (T-160)', () => {
    const sections = {
      height: 'basics',
      job: 'basics',
      education: 'basics',
      lifestyle: 'lifestyle',
      familyPlans: 'family',
      interests: 'about',
      languages: 'about',
      lookingFor: 'about',
    } as const;
    for (const [key, section] of Object.entries(sections)) {
      expect(editTargetFor(key as keyof typeof sections)).toEqual({ screen: 'DetailsEdit', params: { section } });
    }
  });
});

describe('percentOf', () => {
  it('rounds and clamps', () => {
    expect(percentOf(build([], 64.6))).toBe(65);
    expect(percentOf(build([], 140))).toBe(100);
    expect(percentOf(build([], -3))).toBe(0);
  });
});
