/**
 * Profile details v1 (T-114): the option lists and limits the API accepts and serves.
 *
 * The server owns the KEYS; labels, emoji and translations live in the mobile i18n files. Enum
 * lists mirror the Prisma enums (a spec fails when they drift). `interests`, `lookingFor` and
 * `languages` are stored as text[] and validated against the lists below, so a key can be added
 * here without a migration (never rename or remove a key that profiles may already store).
 *
 * @module Identity/ProfileOptions
 */

/** Bump when any list or limit below changes (clients may cache GET /profiles/options by it). */
export const PROFILE_OPTIONS_VERSION = '2026-11-30';

export const EDUCATION_LEVELS = ['SECONDARY', 'VOCATIONAL', 'BACHELORS', 'MASTERS', 'PHD'] as const;
export const EXERCISE_HABITS = ['ACTIVE', 'SOMETIMES', 'RARELY', 'NEVER'] as const;
export const DRINKING_HABITS = ['NEVER', 'RARELY', 'SOCIALLY', 'REGULARLY', 'SOBER'] as const;
export const SMOKING_HABITS = ['NEVER', 'SOCIALLY', 'REGULARLY', 'TRYING_TO_QUIT'] as const;
export const CANNABIS_HABITS = ['NEVER', 'SOCIALLY', 'REGULARLY', 'TRYING_TO_QUIT'] as const;
export const KIDS_STATUSES = ['NONE', 'HAS_KIDS'] as const;
export const KIDS_PLANS = ['WANTS', 'DOES_NOT_WANT', 'OPEN', 'NOT_SURE'] as const;
export const RELIGIONS = [
  'AGNOSTIC',
  'ATHEIST',
  'BUDDHIST',
  'CHRISTIAN',
  'HINDU',
  'JEWISH',
  'MUSLIM',
  'SIKH',
  'SPIRITUAL',
  'OTHER',
  'PREFER_NOT_TO_SAY',
] as const;
export const POLITICAL_VIEWS = [
  'LEFT',
  'CENTRE_LEFT',
  'CENTRE',
  'CENTRE_RIGHT',
  'RIGHT',
  'APOLITICAL',
  'OTHER',
  'PREFER_NOT_TO_SAY',
] as const;
export const STAR_SIGNS = [
  'ARIES',
  'TAURUS',
  'GEMINI',
  'CANCER',
  'LEO',
  'VIRGO',
  'LIBRA',
  'SCORPIO',
  'SAGITTARIUS',
  'CAPRICORN',
  'AQUARIUS',
  'PISCES',
] as const;

/**
 * Profile editor v3 (T-219): the lifestyle choices a person may answer with "Prefer not to say".
 * The filter lists above stay without it (a filter never asks for "prefer not to say"); the
 * profile accepts it, stores it and never shows it to other users.
 */
export const DRINKING_PROFILE_VALUES = [...DRINKING_HABITS, 'PREFER_NOT_TO_SAY'] as const;
export const SMOKING_PROFILE_VALUES = [...SMOKING_HABITS, 'PREFER_NOT_TO_SAY'] as const;
export const CANNABIS_PROFILE_VALUES = [...CANNABIS_HABITS, 'PREFER_NOT_TO_SAY'] as const;

/**
 * T-219: the fields a person can hide from other users (`Profile.hiddenFields`). Every key is a
 * detail field of the public profile. Religion and politics are also here so one list answers
 * "is this shown", but they additionally need their own visible flag (consent flow).
 */
export const HIDEABLE_FIELDS = [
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
  'languages',
  'interests',
  'favoriteInterest',
  'lookingFor',
  'values',
  'causes',
  'religion',
  'politics',
] as const;
export type HideableField = (typeof HIDEABLE_FIELDS)[number];

/** What a new profile hides until the person turns it on. */
export const DEFAULT_HIDDEN_FIELDS: readonly HideableField[] = ['religion', 'politics', 'cannabis'];

/** Special-category fields (GDPR Art. 9): only written through the sensitive endpoint. */
export const SENSITIVE_PROFILE_FIELDS = ['religion', 'politics'] as const;
export type SensitiveProfileField = (typeof SENSITIVE_PROFILE_FIELDS)[number];

/** The value that is stored but never shown to other users, whatever the visible flag says. */
export const PREFER_NOT_TO_SAY = 'PREFER_NOT_TO_SAY';

export const SENSITIVE_VALUES: Record<SensitiveProfileField, readonly string[]> = {
  religion: RELIGIONS,
  politics: POLITICAL_VIEWS,
};

export const INTEREST_CATEGORIES = [
  'outdoors',
  'sport',
  'food_drink',
  'culture',
  'home',
  'values',
] as const;
export type InterestCategory = (typeof INTEREST_CATEGORIES)[number];

export interface InterestOption {
  key: string;
  category: InterestCategory;
}

const interestsOf = (category: InterestCategory, keys: readonly string[]): InterestOption[] =>
  keys.map((key) => ({ key, category }));

/** lower_snake_case keys, grouped by category (the category is a display hint only). */
export const INTERESTS: readonly InterestOption[] = [
  ...interestsOf('outdoors', ['hiking', 'camping', 'cycling', 'beach', 'gardening', 'road_trips']),
  ...interestsOf('sport', ['running', 'gym', 'yoga', 'football', 'tennis', 'swimming', 'dancing']),
  ...interestsOf('food_drink', [
    'cooking',
    'baking',
    'coffee',
    'wine',
    'craft_beer',
    'street_food',
    'restaurants',
  ]),
  ...interestsOf('culture', [
    'museums',
    'live_music',
    'cinema',
    'theatre',
    'reading',
    'photography',
    'festivals',
  ]),
  ...interestsOf('home', ['board_games', 'video_games', 'series', 'pets', 'diy', 'meditation']),
  ...interestsOf('values', [
    'volunteering',
    'sustainability',
    'spirituality',
    'personal_growth',
    'entrepreneurship',
    'language_learning',
    'family_time',
  ]),
];

export const INTEREST_KEYS: readonly string[] = INTERESTS.map((interest) => interest.key);

/** Qualities a person looks for in a partner. */
export const LOOKING_FOR_KEYS = [
  'kindness',
  'humour',
  'ambition',
  'honesty',
  'emotional_maturity',
  'curiosity',
  'loyalty',
  'family_oriented',
  'adventurous',
  'good_communicator',
  'calm',
  'independent',
] as const;

/** Qualities a person values in themselves and others (T-206 "qualities I value"). */
export const VALUES_KEYS = [
  'kindness',
  'honesty',
  'humour',
  'ambition',
  'loyalty',
  'curiosity',
  'patience',
  'openness',
  'confidence',
  'empathy',
  'generosity',
  'reliability',
] as const;

/** Causes a person cares about (T-206). */
export const CAUSE_KEYS = [
  'environment',
  'animal_welfare',
  'mental_health',
  'education',
  'equality',
  'lgbtq_rights',
  'refugees',
  'children',
  'elderly_care',
  'health_research',
  'local_community',
  'volunteering',
] as const;

/** ISO 639-1 codes (lowercase). */
export const LANGUAGE_CODES = [
  'nl',
  'en',
  'de',
  'fr',
  'es',
  'it',
  'pt',
  'tr',
  'ar',
  'pl',
  'ro',
  'zh',
  'hi',
  'ru',
  'uk',
  'ja',
  'ko',
  'el',
  'sv',
  'da',
  'no',
  'fi',
  'cs',
  'hu',
  'bg',
  'hr',
  'sr',
  'sk',
  'sl',
  'he',
  'fa',
  'ur',
  'bn',
  'id',
  'vi',
  'th',
  'ms',
  'sw',
  'af',
  'sq',
  'ku',
] as const;

export const PROFILE_LIMITS = {
  interests: 5,
  lookingFor: 3,
  values: 3,
  causes: 3,
  languages: 5,
  heightCm: { min: 100, max: 250 },
  jobTitle: 100,
  homeCity: 85,
} as const;
