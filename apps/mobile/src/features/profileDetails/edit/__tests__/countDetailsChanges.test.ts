import { BUNDLED_PROFILE_OPTIONS } from '../../bundledOptions';
import { countDetailsChanges, EMPTY_DETAILS_FORM, type DetailsForm } from '../detailsForm';

const range = BUNDLED_PROFILE_OPTIONS.limits.heightCm;
const base: DetailsForm = {
  ...EMPTY_DETAILS_FORM,
  heightCm: '180',
  jobTitle: 'Designer',
  exercise: 'ACTIVE',
  interests: ['hiking', 'cooking'],
};

describe('countDetailsChanges', () => {
  it('is 0 for an untouched form and counts each differing field once', () => {
    expect(countDetailsChanges(base, { ...base }, range)).toBe(0);
    expect(countDetailsChanges(base, { ...base, heightCm: '182', exercise: null }, range)).toBe(2);
    expect(countDetailsChanges(base, { ...base, interests: ['cooking', 'hiking'] }, range)).toBe(0);
    expect(countDetailsChanges(base, { ...base, interests: ['hiking'] }, range)).toBe(1);
  });

  it('ignores edits that trim back to the same text', () => {
    expect(countDetailsChanges(base, { ...base, jobTitle: 'Designer  ' }, range)).toBe(0);
  });

  it('counts an unparseable height as one change', () => {
    expect(countDetailsChanges(base, { ...base, heightCm: '9' }, range)).toBe(1);
  });
});
