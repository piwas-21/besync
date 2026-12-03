import { cleanKeyList, cleanProfileText } from './profile-details.transforms';

describe('profile details transforms', () => {
  describe('cleanProfileText', () => {
    it('passes undefined and null through', () => {
      expect(cleanProfileText(undefined)).toBeUndefined();
      expect(cleanProfileText(null)).toBeNull();
    });

    it('trims and collapses whitespace', () => {
      expect(cleanProfileText('  Product   designer ')).toBe('Product designer');
    });

    it('turns an empty string into null (clear)', () => {
      expect(cleanProfileText('   ')).toBeNull();
    });

    it('leaves non-strings for the validators to reject', () => {
      expect(cleanProfileText(5)).toBe(5);
    });
  });

  describe('cleanKeyList', () => {
    it('returns non-arrays unchanged', () => {
      expect(cleanKeyList(null, false)).toBeNull();
      expect(cleanKeyList('nl', true)).toBe('nl');
    });

    it('trims strings and optionally lowercases', () => {
      expect(cleanKeyList([' NL ', 'En'], true)).toEqual(['nl', 'en']);
      expect(cleanKeyList([' Hiking '], false)).toEqual(['Hiking']);
    });

    it('keeps non-string items so the validators reject them', () => {
      expect(cleanKeyList(['a', 1], false)).toEqual(['a', 1]);
    });
  });
});
