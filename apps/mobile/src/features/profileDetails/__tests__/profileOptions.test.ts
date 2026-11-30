import * as fs from 'fs';
import * as path from 'path';
import { profileApi } from '../../../api/profile';
import { setLocaleForTests } from '../../../i18n';
import { en, nl } from '../../../i18n/dictionary';
import { BUNDLED_PROFILE_OPTIONS } from '../bundledOptions';
import { formatDistance, formatHeight } from '../format';
import {
  fieldLabel,
  humanizeKey,
  causeEmoji,
  causeLabel,
  interestCategoryLabel,
  interestEmoji,
  interestLabel,
  languageLabel,
  lookingForLabel,
  optionLabel,
  valueEmoji,
  valueLabel,
} from '../labels';
import { loadProfileOptions, resetProfileOptionsForTests } from '../useProfileOptions';
import { ENUM_FIELDS, SENSITIVE_FIELDS } from '../types';

jest.mock('../../../api/profile', () => ({ profileApi: { getOptions: jest.fn() } }));
const getOptions = profileApi.getOptions as jest.MockedFunction<typeof profileApi.getOptions>;

const enKeys = new Set(Object.keys(en));
const nlKeys = new Set(Object.keys(nl));
const expectKey = (key: string) => {
  expect({ key, en: enKeys.has(key), nl: nlKeys.has(key) }).toEqual({ key, en: true, nl: true });
};

afterEach(() => {
  setLocaleForTests(null);
  resetProfileOptionsForTests();
  getOptions.mockReset();
});

describe('i18n completeness for every bundled option key', () => {
  it('has EN and NL labels for every enum and sensitive value', () => {
    for (const field of [...ENUM_FIELDS, ...SENSITIVE_FIELDS]) {
      for (const value of BUNDLED_PROFILE_OPTIONS.enums[field]) expectKey(`profileOptions.${field}.${value}`);
    }
  });

  it('has labels for every interest, interest category, quality and language', () => {
    for (const { key, category } of BUNDLED_PROFILE_OPTIONS.interests) {
      expectKey(`profileOptions.interest.${key}`);
      expectKey(`profileOptions.interestCategory.${category}`);
      expect({ key, emoji: interestEmoji(key) !== null }).toEqual({ key, emoji: true });
    }
    for (const key of BUNDLED_PROFILE_OPTIONS.lookingFor) expectKey(`profileOptions.lookingFor.${key}`);
    for (const key of BUNDLED_PROFILE_OPTIONS.values) {
      expectKey(`profileOptions.value.${key}`);
      expect({ key, emoji: valueEmoji(key) !== null }).toEqual({ key, emoji: true });
    }
    for (const key of BUNDLED_PROFILE_OPTIONS.causes) {
      expectKey(`profileOptions.cause.${key}`);
      expect({ key, emoji: causeEmoji(key) !== null }).toEqual({ key, emoji: true });
    }
    for (const code of BUNDLED_PROFILE_OPTIONS.languages) expectKey(`profileOptions.language.${code}`);
  });

  it('has a field title for every details field', () => {
    for (const field of [
      ...ENUM_FIELDS,
      ...SENSITIVE_FIELDS,
      'heightCm',
      'jobTitle',
      'homeCity',
      'languages',
      'interests',
      'lookingFor',
      'favoriteInterest',
      'values',
      'causes',
    ] as const) {
      expectKey(`profileOptions.field.${field}`);
      expect(fieldLabel(field)).not.toContain('profileOptions.');
    }
  });
});

describe('bundled copy mirrors the server constants (T-114)', () => {
  const serverFile = path.resolve(
    __dirname,
    '../../../../../../services/core-api/src/domains/identity/constants/profile-options.ts',
  );
  const source = fs.existsSync(serverFile) ? fs.readFileSync(serverFile, 'utf8') : null;
  const listOf = (name: string): string[] => {
    const match = new RegExp(`export const ${name}[^=]*= \\[([\\s\\S]*?)\\]`).exec(source ?? '');
    return match ? [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
  };
  const run = source ? it : it.skip;

  run('has the same enum lists, qualities and languages as the server', () => {
    const pairs: [string, readonly string[]][] = [
      ['EDUCATION_LEVELS', BUNDLED_PROFILE_OPTIONS.enums.educationLevel],
      ['EXERCISE_HABITS', BUNDLED_PROFILE_OPTIONS.enums.exercise],
      ['DRINKING_HABITS', BUNDLED_PROFILE_OPTIONS.enums.drinking],
      ['SMOKING_HABITS', BUNDLED_PROFILE_OPTIONS.enums.smoking],
      ['CANNABIS_HABITS', BUNDLED_PROFILE_OPTIONS.enums.cannabis],
      ['VALUES_KEYS', BUNDLED_PROFILE_OPTIONS.values],
      ['CAUSE_KEYS', BUNDLED_PROFILE_OPTIONS.causes],
      ['KIDS_STATUSES', BUNDLED_PROFILE_OPTIONS.enums.kidsHas],
      ['KIDS_PLANS', BUNDLED_PROFILE_OPTIONS.enums.kidsWants],
      ['RELIGIONS', BUNDLED_PROFILE_OPTIONS.enums.religion],
      ['POLITICAL_VIEWS', BUNDLED_PROFILE_OPTIONS.enums.politics],
      ['STAR_SIGNS', BUNDLED_PROFILE_OPTIONS.enums.starSign],
      ['LOOKING_FOR_KEYS', BUNDLED_PROFILE_OPTIONS.lookingFor],
      ['LANGUAGE_CODES', BUNDLED_PROFILE_OPTIONS.languages],
    ];
    for (const [name, bundled] of pairs) expect({ name, list: [...bundled] }).toEqual({ name, list: listOf(name) });
  });

  run('has every server interest key and the same version', () => {
    const block = /export const INTERESTS[\s\S]*?\n\];/.exec(source ?? '')?.[0] ?? '';
    const serverKeys = [...block.matchAll(/'([a-z_]+)'/g)]
      .map((m) => m[1])
      .filter((k) => !['outdoors', 'sport', 'food_drink', 'culture', 'home', 'values'].includes(k));
    expect(BUNDLED_PROFILE_OPTIONS.interests.map((i) => i.key)).toEqual(serverKeys);
    expect(source).toContain(`PROFILE_OPTIONS_VERSION = '${BUNDLED_PROFILE_OPTIONS.version}'`);
  });
});

describe('labels', () => {
  it('translates known keys in EN and NL', () => {
    setLocaleForTests('en');
    expect(optionLabel('kidsWants', 'WANTS')).toBe('Wants kids');
    expect(interestLabel('road_trips')).toBe('Road trips');
    expect(languageLabel('NL')).toBe('Dutch');
    setLocaleForTests('nl');
    expect(optionLabel('kidsWants', 'WANTS')).toBe('Wil kinderen');
    expect(lookingForLabel('humour')).toBe('Humor');
    expect(interestCategoryLabel('food_drink')).toBe('Eten & drinken');
  });

  it('falls back for keys a newer server may send', () => {
    setLocaleForTests('en');
    expect(optionLabel('drinking', 'ONLY_ON_FRIDAYS')).toBe('Only on fridays');
    expect(interestLabel('padel')).toBe('Padel');
    expect(interestEmoji('padel')).toBeNull();
    expect(lookingForLabel('patience')).toBe('Patience');
    expect(interestCategoryLabel('nightlife')).toBe('Nightlife');
    expect(languageLabel('eo')).toBe('EO');
    expect(humanizeKey('TRYING_TO_QUIT')).toBe('Trying to quit');
  });

  it('does not treat inherited object keys as translations', () => {
    expect(interestLabel('constructor')).toBe('Constructor');
  });
});

describe('values and causes labels (T-206)', () => {
  it('translates in EN and NL and falls back for unknown keys', () => {
    setLocaleForTests('en');
    expect(valueLabel('kindness')).toBe('Kindness');
    expect(causeLabel('lgbtq_rights')).toBe('LGBTQ+ rights');
    expect(causeLabel('space_travel')).toBe('Space travel');
    expect(valueEmoji('constructor')).toBeNull();
    expect(causeEmoji('nope')).toBeNull();
    setLocaleForTests('nl');
    expect(valueLabel('patience')).toBe('Geduld');
    expect(causeLabel('animal_welfare')).toBe('Dierenwelzijn');
    expect(optionLabel('cannabis', 'NEVER')).toBe('Gebruikt geen cannabis');
  });
});

describe('formatters', () => {
  it('formats height', () => {
    setLocaleForTests('en');
    expect(formatHeight(178)).toBe('178 cm');
  });

  it('formats the rounded distance with its edges', () => {
    setLocaleForTests('en');
    expect(formatDistance(undefined)).toBeNull();
    expect(formatDistance(null)).toBeNull();
    expect(formatDistance(Number.NaN)).toBeNull();
    expect(formatDistance(-3)).toBeNull();
    expect(formatDistance(0)).toBe('Less than 1 km away');
    expect(formatDistance(1)).toBe('1 km away');
    expect(formatDistance(35)).toBe('35 km away');
    expect(formatDistance(99)).toBe('99 km away');
    expect(formatDistance(100)).toBe('100+ km away');
    expect(formatDistance(140)).toBe('100+ km away');
    setLocaleForTests('nl');
    expect(formatDistance(0)).toBe('Minder dan 1 km bij je vandaan');
    expect(formatDistance(12)).toBe('12 km bij je vandaan');
  });
});

describe('loadProfileOptions', () => {
  const server = { ...BUNDLED_PROFILE_OPTIONS, version: '2027-01-01', lookingFor: ['kindness', 'patience'] };

  it('fetches once and serves the cache afterwards', async () => {
    getOptions.mockResolvedValue(server);
    await expect(loadProfileOptions()).resolves.toBe(server);
    await expect(loadProfileOptions()).resolves.toBe(server);
    expect(getOptions).toHaveBeenCalledTimes(1);
  });

  it('shares one request between concurrent callers', async () => {
    getOptions.mockResolvedValue(server);
    const [a, b] = await Promise.all([loadProfileOptions(), loadProfileOptions()]);
    expect(a).toBe(b);
    expect(getOptions).toHaveBeenCalledTimes(1);
  });

  it('falls back to the bundled copy on failure and retries next time', async () => {
    getOptions.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(server);
    await expect(loadProfileOptions()).resolves.toBe(BUNDLED_PROFILE_OPTIONS);
    await expect(loadProfileOptions()).resolves.toBe(server);
    expect(getOptions).toHaveBeenCalledTimes(2);
  });

  it('ignores an unusable body', async () => {
    getOptions.mockResolvedValue({ version: 'x' } as never);
    await expect(loadProfileOptions()).resolves.toBe(BUNDLED_PROFILE_OPTIONS);
  });
});
