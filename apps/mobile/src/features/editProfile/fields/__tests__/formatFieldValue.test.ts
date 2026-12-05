import { setLocaleForTests } from '../../../../i18n';
import { formatGender, formatIntention, formatTextPreview, intentionDescription } from '../formatFieldValue';

afterEach(() => setLocaleForTests(null));

describe('formatGender', () => {
  beforeEach(() => setLocaleForTests('en'));

  it('uses the onboarding labels for the four stored values', () => {
    expect(formatGender('man')).toBe('Man');
    expect(formatGender('woman')).toBe('Woman');
    expect(formatGender('non-binary')).toBe('Non-binary');
    expect(formatGender('prefer-not-to-say')).toBe('Prefer not to say');
  });

  it('humanizes an unknown (legacy free-text) value instead of hiding it', () => {
    expect(formatGender('genderfluid')).toBe('Genderfluid');
    expect(formatGender('agender_person')).toBe('Agender person');
  });

  it('is null for nothing stored', () => {
    expect(formatGender(undefined)).toBeNull();
    expect(formatGender(null)).toBeNull();
    expect(formatGender('   ')).toBeNull();
  });

  it('follows the language', () => {
    setLocaleForTests('nl');
    expect(formatGender('man')).toBe('Man');
    expect(formatGender('woman')).toBe('Vrouw');
  });
});

describe('formatIntention', () => {
  beforeEach(() => setLocaleForTests('en'));

  it('uses the label of a known mode and humanizes an unknown one', () => {
    expect(formatIntention('LONG_TERM_PARTNER')).toBe('Life partner');
    expect(formatIntention('SOMETHING_NEW')).toBe('Something new');
    expect(formatIntention(null)).toBeNull();
  });

  it('has a one-line description for every mode', () => {
    expect(intentionDescription('LONG_TERM_PARTNER')).toBe('Ready for your forever person');
  });
});

describe('formatTextPreview', () => {
  it('flattens line breaks and is null when empty', () => {
    expect(formatTextPreview('Hi\n\nthere   you')).toBe('Hi there you');
    expect(formatTextPreview('  ')).toBeNull();
    expect(formatTextPreview(undefined)).toBeNull();
  });
});
