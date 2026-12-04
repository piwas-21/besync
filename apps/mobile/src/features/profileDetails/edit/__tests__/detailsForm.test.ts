import { setLocaleForTests } from '../../../../i18n';
import { fieldLabel } from '../../labels';
import { BUNDLED_PROFILE_OPTIONS } from '../../bundledOptions';
import { readApiMessages } from '../apiMessages';
import {
  buildDetailsPatch,
  clampCodePoints,
  EMPTY_DETAILS_FORM,
  formFromProfile,
  parseHeight,
  toggleWithLimit,
  type DetailsForm,
} from '../detailsForm';

const range = BUNDLED_PROFILE_OPTIONS.limits.heightCm;
const base: DetailsForm = {
  ...EMPTY_DETAILS_FORM,
  heightCm: '180',
  jobTitle: 'Designer',
  exercise: 'ACTIVE',
  interests: ['hiking', 'cooking'],
};

describe('parseHeight', () => {
  it('accepts whole numbers in range and "" as clear', () => {
    expect(parseHeight('178', range)).toEqual({ ok: true, value: 178 });
    expect(parseHeight(' 100 ', range)).toEqual({ ok: true, value: 100 });
    expect(parseHeight('', range)).toEqual({ ok: true, value: null });
  });

  it.each(['99', '251', '1.8', 'abc', '-170', '17 8', '0178'])('rejects %p', (text) => {
    expect(parseHeight(text, range)).toEqual({ ok: false });
  });
});

describe('buildDetailsPatch', () => {
  it('is empty when nothing changed', () => {
    expect(buildDetailsPatch(base, { ...base }, range)).toEqual({ ok: true, patch: {} });
  });

  it('contains only the changed keys, the height as a number', () => {
    const result = buildDetailsPatch(base, { ...base, heightCm: '181', drinking: 'SOCIALLY' }, range);
    expect(result).toEqual({ ok: true, patch: { heightCm: 181, drinking: 'SOCIALLY' } });
    expect(typeof (result.ok && result.patch.heightCm)).toBe('number');
  });

  it('clears scalars with null and lists with []', () => {
    const result = buildDetailsPatch(
      base,
      { ...base, heightCm: '', jobTitle: '   ', exercise: null, interests: [] },
      range,
    );
    expect(result).toEqual({ ok: true, patch: { heightCm: null, jobTitle: null, exercise: null, interests: [] } });
  });

  it('trims text and ignores a pure whitespace difference', () => {
    expect(buildDetailsPatch(base, { ...base, jobTitle: '  Designer ' }, range)).toEqual({ ok: true, patch: {} });
    expect(buildDetailsPatch(base, { ...base, jobTitle: ' Chef ' }, range)).toEqual({
      ok: true,
      patch: { jobTitle: 'Chef' },
    });
  });

  it('treats a reordered list as unchanged and a different list as changed', () => {
    expect(buildDetailsPatch(base, { ...base, interests: ['cooking', 'hiking'] }, range)).toEqual({ ok: true, patch: {} });
    expect(buildDetailsPatch(base, { ...base, interests: ['cooking', 'yoga'] }, range)).toEqual({
      ok: true,
      patch: { interests: ['cooking', 'yoga'] },
    });
  });

  it('refuses an invalid height and never builds a patch from it', () => {
    expect(buildDetailsPatch(base, { ...base, heightCm: '90' }, range)).toEqual({ ok: false, heightInvalid: true });
  });

  it('never contains religion or politics keys', () => {
    const everything: DetailsForm = {
      heightCm: '170',
      jobTitle: 'a',
      homeCity: 'b',
      educationLevel: 'PHD',
      exercise: 'ACTIVE',
      drinking: 'NEVER',
      smoking: 'NEVER',
      kidsHas: 'NONE',
      kidsWants: 'OPEN',
      starSign: 'LEO',
      languages: ['nl'],
      interests: ['yoga'],
      lookingFor: ['kindness'],
      cannabis: 'NEVER',
      favoriteInterest: 'yoga',
      values: ['honesty'],
      causes: ['environment'],
    };
    const result = buildDetailsPatch(EMPTY_DETAILS_FORM, everything, range);
    expect(result.ok).toBe(true);
    const keys = result.ok ? Object.keys(result.patch) : [];
    expect(keys).toHaveLength(17);
    expect(keys.filter((k) => /religion|politics|visible/i.test(k))).toEqual([]);
    expect(keys).toEqual([
      'heightCm',
      'jobTitle',
      'homeCity',
      'educationLevel',
      'exercise',
      'drinking',
      'smoking',
      'cannabis',
      'kidsHas',
      'kidsWants',
      'starSign',
      'favoriteInterest',
      'languages',
      'interests',
      'lookingFor',
      'values',
      'causes',
    ]);
  });

  it('reads an invalid stored height as none: clearing it sends nothing, a valid one is sent', () => {
    const stale = { ...base, heightCm: '999' };
    expect(buildDetailsPatch(stale, { ...stale, heightCm: '' }, range)).toEqual({ ok: true, patch: {} });
    expect(buildDetailsPatch(stale, { ...stale, heightCm: '175' }, range)).toEqual({ ok: true, patch: { heightCm: 175 } });
  });

  it('sends a changed favorite interest, and a copy of a changed list', () => {
    const current = { ...base, favoriteInterest: 'hiking', languages: ['nl'] };
    const result = buildDetailsPatch(base, current, range);
    expect(result).toEqual({ ok: true, patch: { favoriteInterest: 'hiking', languages: ['nl'] } });
    expect(result.ok && result.patch.languages).not.toBe(current.languages);
  });
});

describe('formFromProfile', () => {
  it('maps columns and treats missing ones as empty', () => {
    expect(formFromProfile({ heightCm: 178, kidsWants: 'OPEN', languages: ['nl'] })).toEqual({
      ...EMPTY_DETAILS_FORM,
      heightCm: '178',
      kidsWants: 'OPEN',
      languages: ['nl'],
    });
    expect(formFromProfile({ heightCm: null, jobTitle: null })).toEqual(EMPTY_DETAILS_FORM);
  });
});

describe('toggleWithLimit', () => {
  it('adds, removes and refuses past the limit', () => {
    expect(toggleWithLimit(['a'], 'b', 2)).toEqual(['a', 'b']);
    expect(toggleWithLimit(['a', 'b'], 'a', 2)).toEqual(['b']);
    expect(toggleWithLimit(['a', 'b'], 'c', 2)).toEqual(['a', 'b']);
  });

  it('does not mutate its input', () => {
    const list = Object.freeze(['a']);
    expect(toggleWithLimit(list, 'b', 5)).not.toBe(list);
    expect(list).toEqual(['a']);
  });
});

describe('clampCodePoints', () => {
  it('counts code points, not UTF-16 units', () => {
    expect(clampCodePoints('abcdef', 3)).toBe('abc');
    expect(clampCodePoints('😀😀😀', 2)).toBe('😀😀');
    expect(clampCodePoints('ab', 5)).toBe('ab');
  });
});

describe('readApiMessages', () => {
  const body = (message: unknown, status = 400) => ({ response: { status, data: { message } } });

  it('maps known fields from a 400 message array to localized labels, never the raw text', () => {
    const text = readApiMessages(body(['heightCm must be between 100 and 250', 'interests must contain no more than 5 elements']));
    expect(text).toBe(`These details could not be saved: ${fieldLabel('heightCm')}, ${fieldLabel('interests')}. Check them and try again.`);
    expect(text).not.toContain('must be');
  });

  it('reads a single string message and the each-value form, deduplicating fields', () => {
    expect(readApiMessages(body('kidsWants must be one of the following values: A, B'))).toContain(fieldLabel('kidsWants'));
    const text = readApiMessages(body(['each value in languages must be one of the following values: x', 'languages must be an array']));
    expect(text).toBe(`These details could not be saved: ${fieldLabel('languages')}. Check them and try again.`);
  });

  it('uses a neutral sentence for unknown fields or text', () => {
    const neutral = 'Some details could not be saved. Check them and try again.';
    expect(readApiMessages(body('Not found'))).toBe(neutral);
    expect(readApiMessages(body(['property religion should not exist']))).toBe(neutral);
  });

  it('is Dutch in the Dutch locale', () => {
    setLocaleForTests('nl');
    try {
      expect(readApiMessages(body(['jobTitle must be a string']))).toContain(fieldLabel('jobTitle'));
      expect(readApiMessages(body('Not found'))).toContain('Controleer');
    } finally {
      setLocaleForTests('en');
    }
  });

  it('ignores non-400 answers so the caller shows its own fallback', () => {
    expect(readApiMessages(body('Internal server error', 500))).toBeNull();
    expect(readApiMessages(body('ThrottlerException: Too Many Requests', 429))).toBeNull();
    expect(readApiMessages(body(['heightCm must be a whole number'], 401))).toBeNull();
    expect(readApiMessages({ response: { data: { message: 'x' } } })).toBeNull();
  });

  it('returns null when there is nothing readable', () => {
    expect(readApiMessages(new Error('Network Error'))).toBeNull();
    expect(readApiMessages(body([]))).toBeNull();
    expect(readApiMessages(body([42, ' ']))).toBeNull();
    expect(readApiMessages(null)).toBeNull();
  });
});
