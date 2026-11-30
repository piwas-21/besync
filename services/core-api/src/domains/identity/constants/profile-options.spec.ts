import {
  CannabisHabit,
  DrinkingHabit,
  EducationLevel,
  ExerciseHabit,
  KidsPlan,
  KidsStatus,
  Politics,
  Religion,
  SmokingHabit,
  StarSign,
} from '../../../../prisma/generated/prisma/enums';
import {
  CANNABIS_HABITS,
  DRINKING_HABITS,
  EDUCATION_LEVELS,
  EXERCISE_HABITS,
  INTERESTS,
  INTEREST_CATEGORIES,
  INTEREST_KEYS,
  KIDS_PLANS,
  KIDS_STATUSES,
  LANGUAGE_CODES,
  LOOKING_FOR_KEYS,
  POLITICAL_VIEWS,
  PROFILE_LIMITS,
  RELIGIONS,
  SMOKING_HABITS,
  STAR_SIGNS,
} from './profile-options';
import { buildProfileOptions } from './profile-options.response';

const valuesOf = (prismaEnum: Record<string, string>) => Object.values(prismaEnum).sort();

describe('profile option lists', () => {
  it.each([
    ['EducationLevel', EDUCATION_LEVELS, EducationLevel],
    ['ExerciseHabit', EXERCISE_HABITS, ExerciseHabit],
    ['DrinkingHabit', DRINKING_HABITS, DrinkingHabit],
    ['SmokingHabit', SMOKING_HABITS, SmokingHabit],
    ['CannabisHabit', CANNABIS_HABITS, CannabisHabit],
    ['KidsStatus', KIDS_STATUSES, KidsStatus],
    ['KidsPlan', KIDS_PLANS, KidsPlan],
    ['Religion', RELIGIONS, Religion],
    ['Politics', POLITICAL_VIEWS, Politics],
    ['StarSign', STAR_SIGNS, StarSign],
  ])('%s mirrors the Prisma enum exactly', (_name, list, prismaEnum) => {
    expect([...list].sort()).toEqual(valuesOf(prismaEnum));
  });

  it('has about 40 interests in lower_snake_case, unique, each in a known category', () => {
    expect(INTERESTS.length).toBeGreaterThanOrEqual(36);
    expect(new Set(INTEREST_KEYS).size).toBe(INTEREST_KEYS.length);
    for (const { key, category } of INTERESTS) {
      expect(key).toMatch(/^[a-z]+(_[a-z]+)*$/);
      expect(INTEREST_CATEGORIES).toContain(category);
    }
  });

  it('has 12 unique lower_snake_case looking-for keys', () => {
    expect(LOOKING_FOR_KEYS).toHaveLength(12);
    expect(new Set(LOOKING_FOR_KEYS).size).toBe(12);
    for (const key of LOOKING_FOR_KEYS) expect(key).toMatch(/^[a-z]+(_[a-z]+)*$/);
  });

  it('has about 40 unique lowercase ISO 639-1 language codes incl. the required ones', () => {
    expect(LANGUAGE_CODES.length).toBeGreaterThanOrEqual(40);
    expect(new Set(LANGUAGE_CODES).size).toBe(LANGUAGE_CODES.length);
    for (const code of LANGUAGE_CODES) expect(code).toMatch(/^[a-z]{2}$/);
    for (const required of ['nl', 'en', 'de', 'fr', 'es', 'it', 'pt', 'tr', 'ar', 'pl', 'ro']) {
      expect(LANGUAGE_CODES).toContain(required);
    }
  });
});

describe('buildProfileOptions (GET /profiles/options body)', () => {
  it('serves keys, enums and the agreed limits', () => {
    const options = buildProfileOptions();

    expect(options.version).toBe('2026-11-30');
    expect(Object.keys(options.enums).sort()).toEqual(
      [
        'cannabis',
        'drinking',
        'educationLevel',
        'exercise',
        'kidsHas',
        'kidsWants',
        'politics',
        'religion',
        'smoking',
        'starSign',
      ].sort()
    );
    expect(options.enums.religion).toContain('PREFER_NOT_TO_SAY');
    expect(options.interests).toEqual(INTERESTS);
    expect(options.lookingFor).toEqual([...LOOKING_FOR_KEYS]);
    expect(options.languages).toEqual([...LANGUAGE_CODES]);
    expect(options.limits).toEqual({
      interests: 5,
      lookingFor: 3,
      values: 3,
      causes: 3,
      languages: 5,
      heightCm: { min: 100, max: 250 },
      jobTitle: 100,
      homeCity: 85,
    });
    expect(options.limits).toEqual(JSON.parse(JSON.stringify(PROFILE_LIMITS)));
  });

  it('returns copies: mutating a response never changes the constants', () => {
    const first = buildProfileOptions();
    first.languages.push('zz');
    first.interests[0]!.key = 'changed';
    first.enums.religion.length = 0;

    const second = buildProfileOptions();
    expect(second.languages).not.toContain('zz');
    expect(second.interests[0]!.key).not.toBe('changed');
    expect(second.enums.religion.length).toBeGreaterThan(0);
  });
});
