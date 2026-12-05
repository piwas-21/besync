import { hiddenKeys, isFieldHidden, omitHiddenDetails, withFieldVisibility } from '../visibility';
import { foldCity, suggestCities } from '../cities';

describe('visibility helpers', () => {
  it('treats a missing list as nothing hidden', () => {
    expect(hiddenKeys({})).toEqual([]);
    expect(isFieldHidden({}, 'heightCm')).toBe(false);
  });

  it('adds and removes one key without touching the input or the others', () => {
    const profile = { hiddenFields: ['cannabis'] };
    expect(withFieldVisibility(profile, 'heightCm', false)).toEqual(['cannabis', 'heightCm']);
    expect(withFieldVisibility({ hiddenFields: ['cannabis', 'heightCm'] }, 'heightCm', true)).toEqual(['cannabis']);
    expect(withFieldVisibility(profile, 'heightCm', false)).toHaveLength(2);
    expect(profile.hiddenFields).toEqual(['cannabis']);
  });

  it('never lists a key twice', () => {
    expect(withFieldVisibility({ hiddenFields: ['heightCm'] }, 'heightCm', false)).toEqual(['heightCm']);
  });

  it('omits hidden details for comparisons (whyYouTwo viewer side), favorite goes with interests', () => {
    const details = { smoking: 'NEVER', interests: ['hiking'], favoriteInterest: 'hiking', languages: ['nl'] };
    expect(omitHiddenDetails(details, ['smoking'])).toEqual({ interests: ['hiking'], favoriteInterest: 'hiking', languages: ['nl'] });
    expect(omitHiddenDetails(details, ['interests'])).toEqual({ smoking: 'NEVER', languages: ['nl'] });
    expect(omitHiddenDetails(details, [])).toEqual(details);
  });
});

describe('city suggestions', () => {
  it('folds accents and case', () => {
    expect(foldCity('  LIÈGE ')).toBe('liege');
  });

  it('ranks prefix matches before word and inner matches, and caps the list', () => {
    expect(suggestCities('utr')[0]).toBe('Utrecht');
    expect(suggestCities('den')).toEqual(expect.arrayContaining(['Den Haag', 'Den Bosch']));
    expect(suggestCities('a', 3)).toHaveLength(3);
    expect(suggestCities('liege')).toContain('Liège');
  });

  it('suggests nothing for an empty or unknown query', () => {
    expect(suggestCities('  ')).toEqual([]);
    expect(suggestCities('zzzz')).toEqual([]);
  });
});
