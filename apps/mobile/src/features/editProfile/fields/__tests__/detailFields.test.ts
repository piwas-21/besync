import { setLocaleForTests } from '../../../../i18n';
import { BUNDLED_PROFILE_OPTIONS } from '../../../profileDetails/bundledOptions';
import { buildDetailsPatch, formFromProfile, type DetailsForm } from '../../../profileDetails/edit/detailsForm';
import { buildFieldPatch, formatDetailValue, type DetailField } from '../detailFields';

const RANGE = BUNDLED_PROFILE_OPTIONS.limits.heightCm;

beforeEach(() => setLocaleForTests('en'));
afterEach(() => setLocaleForTests(null));

describe('formatDetailValue', () => {
  it('shows the height in cm and nothing when it is not set', () => {
    expect(formatDetailValue('heightCm', { heightCm: 178 })).toBe('178 cm');
    expect(formatDetailValue('heightCm', { heightCm: null })).toBeNull();
    expect(formatDetailValue('heightCm', {})).toBeNull();
  });

  it('shows job and home city as one clean line', () => {
    expect(formatDetailValue('jobTitle', { jobTitle: '  Chef\n at  a café ' })).toBe('Chef at a café');
    expect(formatDetailValue('homeCity', { homeCity: 'Utrecht' })).toBe('Utrecht');
    expect(formatDetailValue('jobTitle', { jobTitle: '   ' })).toBeNull();
    expect(formatDetailValue('homeCity', { homeCity: null })).toBeNull();
  });

  it('shows the label of a choice and a humanized fallback for a key this build does not know', () => {
    expect(formatDetailValue('exercise', { exercise: 'ACTIVE' })).toBe('Exercises a lot');
    expect(formatDetailValue('starSign', { starSign: 'ARIES' })).toBe('Aries');
    expect(formatDetailValue('drinking', { drinking: 'WEEKEND_ONLY' })).toBe('Weekend only');
    expect(formatDetailValue('smoking', { smoking: null })).toBeNull();
  });

  it('counts interests, singular and plural', () => {
    expect(formatDetailValue('interests', { interests: ['hiking', 'yoga', 'wine'] })).toBe('3 interests');
    expect(formatDetailValue('interests', { interests: ['hiking'] })).toBe('1 interest');
    expect(formatDetailValue('interests', { interests: [] })).toBeNull();
  });

  it('shows the first two languages and what I look for, then "+n"', () => {
    expect(formatDetailValue('languages', { languages: ['nl'] })).toBe('Dutch');
    expect(formatDetailValue('languages', { languages: ['nl', 'en'] })).toBe('Dutch, English');
    expect(formatDetailValue('languages', { languages: ['nl', 'en', 'de'] })).toBe('Dutch, English +1');
    expect(formatDetailValue('lookingFor', { lookingFor: ['kindness', 'humour', 'calm'] })).toBe('Kindness, Humour +1');
    expect(formatDetailValue('lookingFor', {})).toBeNull();
  });

  it('is Dutch on a Dutch device', () => {
    setLocaleForTests('nl');
    expect(formatDetailValue('interests', { interests: ['hiking', 'yoga'] })).toBe('2 interesses');
    expect(formatDetailValue('heightCm', { heightCm: 180 })).toContain('180');
  });
});

const profile = {
  heightCm: 170,
  jobTitle: 'Chef',
  homeCity: 'Utrecht',
  educationLevel: 'BACHELORS',
  exercise: 'ACTIVE',
  drinking: 'SOCIALLY',
  smoking: 'NEVER',
  kidsHas: 'NONE',
  kidsWants: 'OPEN',
  starSign: 'ARIES',
  languages: ['nl', 'en'],
  interests: ['hiking', 'yoga'],
  lookingFor: ['kindness'],
};

/** What the old details screen would have sent for exactly this one change. */
const oldPatch = (field: keyof DetailsForm, value: DetailsForm[keyof DetailsForm]) => {
  const initial = formFromProfile(profile);
  const result = buildDetailsPatch(initial, { ...initial, [field]: value }, RANGE);
  return result.ok ? result.patch : null;
};

describe('buildFieldPatch keeps the payload semantics of buildDetailsPatch', () => {
  const cases: [DetailField, string | readonly string[] | null][] = [
    ['heightCm', '182'],
    ['heightCm', ''],
    ['heightCm', '99'],
    ['heightCm', 'abc'],
    ['jobTitle', '  Baker  '],
    ['jobTitle', '   '],
    ['jobTitle', 'Chef'],
    ['homeCity', 'Delft'],
    ['homeCity', ''],
    ['educationLevel', 'MASTERS'],
    ['educationLevel', null],
    ['exercise', 'NEVER'],
    ['drinking', null],
    ['smoking', 'TRYING_TO_QUIT'],
    ['kidsHas', 'HAS_KIDS'],
    ['kidsWants', null],
    ['starSign', 'LEO'],
    ['languages', ['en', 'nl']],
    ['languages', ['de']],
    ['languages', []],
    ['interests', ['hiking']],
    ['interests', []],
    ['lookingFor', ['kindness', 'humour']],
    ['cannabis', 'SOCIALLY'],
    ['cannabis', null],
    ['favoriteInterest', 'yoga'],
    ['favoriteInterest', null],
    ['values', ['honesty', 'patience']],
    ['causes', []],
  ];
  it.each(cases)('%s -> %j', (field, value) => {
    expect(buildFieldPatch(profile, field, value, RANGE)).toEqual(oldPatch(field, value as DetailsForm[keyof DetailsForm]));
  });

  it('sends the height as a number, null to clear, and trimmed text', () => {
    expect(buildFieldPatch(profile, 'heightCm', '182', RANGE)).toEqual({ heightCm: 182 });
    expect(buildFieldPatch(profile, 'heightCm', '', RANGE)).toEqual({ heightCm: null });
    expect(buildFieldPatch(profile, 'jobTitle', '  Baker ', RANGE)).toEqual({ jobTitle: 'Baker' });
    expect(buildFieldPatch(profile, 'jobTitle', '  ', RANGE)).toEqual({ jobTitle: null });
  });

  it('sends only its own key, an empty list to clear a list, and nothing when nothing changed', () => {
    expect(buildFieldPatch(profile, 'exercise', 'NEVER', RANGE)).toEqual({ exercise: 'NEVER' });
    expect(buildFieldPatch(profile, 'interests', [], RANGE)).toEqual({ interests: [] });
    expect(buildFieldPatch(profile, 'languages', ['en', 'nl'], RANGE)).toEqual({});
    expect(buildFieldPatch(profile, 'heightCm', '170', RANGE)).toEqual({});
  });

  it('refuses an out-of-range or unparseable height (null) so nothing is sent', () => {
    expect(buildFieldPatch(profile, 'heightCm', '99', RANGE)).toBeNull();
    expect(buildFieldPatch(profile, 'heightCm', '1.8', RANGE)).toBeNull();
  });
});

describe('profile data v2 rows (T-206)', () => {
  it('formats cannabis, values and causes', () => {
    expect(formatDetailValue('cannabis', { cannabis: 'NEVER' })).toBe('Does not use cannabis');
    expect(formatDetailValue('cannabis', {})).toBeNull();
    expect(formatDetailValue('values', { values: ['kindness', 'honesty', 'patience'] })).toBe('Kindness, Honesty +1');
    expect(formatDetailValue('causes', { causes: ['environment'] })).toBe('Environment');
    expect(formatDetailValue('causes', { causes: [] })).toBeNull();
  });

  it('shows the favorite only while it is one of the interests', () => {
    expect(formatDetailValue('favoriteInterest', { interests: ['yoga'], favoriteInterest: 'yoga' })).toBe('Yoga');
    expect(formatDetailValue('favoriteInterest', { interests: ['hiking'], favoriteInterest: 'yoga' })).toBeNull();
    expect(formatDetailValue('favoriteInterest', { favoriteInterest: 'yoga' })).toBeNull();
  });

  it('builds a one-key patch for each new field', () => {
    expect(buildFieldPatch(profile, 'cannabis', 'SOCIALLY', RANGE)).toEqual({ cannabis: 'SOCIALLY' });
    expect(buildFieldPatch(profile, 'favoriteInterest', 'yoga', RANGE)).toEqual({ favoriteInterest: 'yoga' });
    expect(buildFieldPatch(profile, 'values', ['honesty'], RANGE)).toEqual({ values: ['honesty'] });
    expect(buildFieldPatch(profile, 'causes', ['environment'], RANGE)).toEqual({ causes: ['environment'] });
  });
});
