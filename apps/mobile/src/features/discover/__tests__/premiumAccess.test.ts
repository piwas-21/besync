import { advancedActiveCount, advancedKeys, dropPrefs, isGated, isPremiumRequired, pausedPrefs, toWire } from '../filters/premiumAccess';
import { draftToOverrides, mergeFilters } from '../filters/model';

const KEYS = ['height', 'lookingFor', 'education', 'exercise', 'drinking', 'smoking', 'cannabis', 'starSign', 'interests'];
const FREE = { premiumKeys: KEYS, premium: false };
const PREMIUM = { premiumKeys: KEYS, premium: true };

describe('premiumAccess (T-228)', () => {
  it('lists the Advanced keys in screen order, only those the server names', () => {
    expect(advancedKeys(FREE)).toEqual(['lookingFor', 'height', 'education', 'exercise', 'drinking', 'smoking', 'cannabis', 'starSign', 'interests']);
    expect(advancedKeys({ premiumKeys: ['smoking', 'age', 'nonsense'], premium: false })).toEqual(['smoking']);
    expect(advancedKeys({ premiumKeys: [], premium: false })).toEqual([]);
  });

  it('gates a Premium key only without Premium', () => {
    expect(isGated(FREE, 'smoking')).toBe(true);
    expect(isGated(FREE, 'languages')).toBe(false);
    expect(isGated(PREMIUM, 'smoking')).toBe(false);
    expect(isGated({ premiumKeys: [], premium: false }, 'smoking')).toBe(false);
  });

  it('strips Premium values and Premium dealbreakers from the wire of a free user, and nothing else', () => {
    const overrides = {
      minAge: 30,
      languages: ['nl'],
      smoking: ['NEVER'],
      interests: ['hiking'],
      minHeightCm: 170,
      verifiedOnly: true,
      dealbreakers: ['languages', 'smoking', 'height'],
      runOut: true,
    };
    expect(toWire(overrides, FREE)).toEqual({
      minAge: 30,
      languages: ['nl'],
      verifiedOnly: true,
      dealbreakers: ['languages'],
      runOut: true,
    });
    expect(toWire(overrides, PREMIUM)).toBe(overrides);
    expect(toWire(overrides, { premiumKeys: [], premium: false })).toBe(overrides);
  });

  it('finds the paused keys: saved Premium values (or dealbreakers) while Premium is not active', () => {
    const overrides = { smoking: ['NEVER'], education: ['ANY'], minHeightCm: 170, languages: ['nl'], dealbreakers: ['exercise'] };
    expect(pausedPrefs(overrides, FREE)).toEqual(['height', 'exercise', 'smoking']);
    expect(pausedPrefs(overrides, PREMIUM)).toEqual([]);
  });

  it('drops a preference with its values and its dealbreaker', () => {
    expect(dropPrefs({ minHeightCm: 170, maxHeightCm: 190, smoking: ['NEVER'], dealbreakers: ['smoking', 'height'] }, ['height'])).toEqual({
      smoking: ['NEVER'],
      dealbreakers: ['smoking'],
    });
  });

  it('counts the active Advanced filters of a draft', () => {
    const { draft } = mergeFilters({ smoking: ['NEVER'], minHeightCm: 170, languages: ['nl'], dealbreakers: [] });
    expect(advancedActiveCount(draft, advancedKeys(PREMIUM))).toBe(2);
  });

  it('keeps a paused dealbreaker when a free user applies something else, and drops it once cleared', () => {
    const previous = { smoking: ['NEVER'], languages: ['nl'], dealbreakers: ['smoking', 'languages'] };
    const view = mergeFilters(toWire(previous, FREE));
    const kept = draftToOverrides(previous, view, { ...view.draft, minAge: 25 }, ['smoking']);
    expect(kept).toMatchObject({ minAge: 25, smoking: ['NEVER'], dealbreakers: ['languages', 'smoking'] });
    const cleared = dropPrefs(draftToOverrides(previous, view, { ...view.draft, minAge: 25 }, []), ['smoking']);
    expect(cleared.smoking).toBeUndefined();
    expect(cleared.dealbreakers).toEqual(['languages']);
  });

  it('recognises the 403 code and nothing else', () => {
    expect(isPremiumRequired({ response: { status: 403, data: { code: 'PREMIUM_FILTER_REQUIRED' } } })).toBe(true);
    expect(isPremiumRequired({ response: { status: 403, data: { code: 'OTHER' } } })).toBe(false);
    expect(isPremiumRequired(new Error('offline'))).toBe(false);
    expect(isPremiumRequired(undefined)).toBe(false);
  });
});
