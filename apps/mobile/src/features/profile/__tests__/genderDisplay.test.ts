import { setLocaleForTests } from '../../../i18n';
import { genderDisplay } from '../genderDisplay';

afterEach(() => setLocaleForTests(null));

describe('genderDisplay', () => {
  it.each([
    ['man', 'Man'],
    ['woman', 'Woman'],
    ['non-binary', 'Non-binary'],
    ['Man', 'Man'],
    ['  WOMAN ', 'Woman'],
  ])('capitalises %p as %p', (value, label) => {
    setLocaleForTests('en');
    expect(genderDisplay(value)).toBe(label);
  });

  it('localises the label', () => {
    setLocaleForTests('nl');
    expect(genderDisplay('woman')).toBe('Vrouw');
    expect(genderDisplay('man')).toBe('Man');
  });

  it('is null when it is not set or the person prefers not to say', () => {
    expect(genderDisplay(undefined)).toBeNull();
    expect(genderDisplay(null)).toBeNull();
    expect(genderDisplay('')).toBeNull();
    expect(genderDisplay('   ')).toBeNull();
    expect(genderDisplay('prefer-not-to-say')).toBeNull();
  });

  it('capitalises a value this build does not know instead of showing it raw', () => {
    expect(genderDisplay('genderqueer')).toBe('Genderqueer');
    expect(genderDisplay('trans_woman')).toBe('Trans woman');
  });
});
