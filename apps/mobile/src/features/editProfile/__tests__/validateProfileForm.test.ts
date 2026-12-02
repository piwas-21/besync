import { validateProfileForm } from '../validateProfileForm';
import { setLocaleForTests } from '../../../i18n';

const TODAY = new Date(2026, 5, 15); // 15 June 2026
const base = { displayName: 'Sam', dateOfBirth: '1990-05-17', bio: '', isEditMode: false };

afterEach(() => setLocaleForTests(null));

describe('validateProfileForm', () => {
  beforeEach(() => setLocaleForTests('en'));

  it('accepts a valid form', () => {
    expect(validateProfileForm(base, TODAY)).toEqual({});
  });

  it('checks the display name length after trimming', () => {
    expect(validateProfileForm({ ...base, displayName: ' S ' }, TODAY)).toEqual({
      displayName: 'Display name must be at least 2 characters',
    });
    expect(validateProfileForm({ ...base, displayName: '   ' }, TODAY).displayName).toBeDefined();
    expect(validateProfileForm({ ...base, displayName: 'Sa' }, TODAY)).toEqual({});
    expect(validateProfileForm({ ...base, displayName: 'x'.repeat(100) }, TODAY)).toEqual({});
    expect(validateProfileForm({ ...base, displayName: 'x'.repeat(101) }, TODAY)).toEqual({
      displayName: 'Display name cannot exceed 100 characters',
    });
  });

  it('limits the bio to 500 characters (not trimmed)', () => {
    expect(validateProfileForm({ ...base, bio: 'x'.repeat(500) }, TODAY)).toEqual({});
    expect(validateProfileForm({ ...base, bio: 'x'.repeat(501) }, TODAY)).toEqual({
      bio: 'Bio cannot exceed 500 characters',
    });
  });

  it('requires the date of birth only when creating', () => {
    expect(validateProfileForm({ ...base, dateOfBirth: '' }, TODAY)).toEqual({
      dateOfBirth: 'Date of birth is required',
    });
    expect(validateProfileForm({ ...base, dateOfBirth: '  ', isEditMode: true }, TODAY)).toEqual({});
    expect(validateProfileForm({ ...base, dateOfBirth: 'garbage', isEditMode: true }, TODAY)).toEqual({});
  });

  it('checks the format, then validity, then age', () => {
    expect(validateProfileForm({ ...base, dateOfBirth: '1990/05/17' }, TODAY).dateOfBirth).toBe(
      'Use format: YYYY-MM-DD',
    );
    expect(validateProfileForm({ ...base, dateOfBirth: '1990-13-45' }, TODAY).dateOfBirth).toBe('Invalid date');
  });

  it('is 18 once the birthday has passed this year, not before', () => {
    expect(validateProfileForm({ ...base, dateOfBirth: '2008-06-10' }, TODAY)).toEqual({});
    expect(validateProfileForm({ ...base, dateOfBirth: '2008-06-20' }, TODAY).dateOfBirth).toBe(
      'You must be at least 18 years old',
    );
    expect(validateProfileForm({ ...base, dateOfBirth: '2008-07-01' }, TODAY).dateOfBirth).toBe(
      'You must be at least 18 years old',
    );
  });

  it('reports several fields at once, in Dutch when the language is Dutch', () => {
    setLocaleForTests('nl');
    expect(validateProfileForm({ displayName: '', dateOfBirth: '', bio: 'x'.repeat(501), isEditMode: false }, TODAY)).toEqual({
      displayName: 'Je weergavenaam moet minimaal 2 tekens bevatten',
      dateOfBirth: 'Geboortedatum is verplicht',
      bio: 'Je bio mag niet langer zijn dan 500 tekens',
    });
  });
});
