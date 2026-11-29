import type { InterestOption, ProfileOptions } from './types';

const interestsOf = (category: string, keys: readonly string[]): InterestOption[] =>
  keys.map((key) => ({ key, category }));

/**
 * A copy of GET /profiles/options as of server version 2026-11-29 (T-114). Used until the server
 * answers, and when it cannot be reached, so the edit screens never stay empty. The server list
 * wins as soon as it arrives; `profileOptions.test.ts` checks every key here has EN/NL labels.
 */
export const BUNDLED_PROFILE_OPTIONS: ProfileOptions = {
  version: '2026-11-29',
  enums: {
    educationLevel: ['SECONDARY', 'VOCATIONAL', 'BACHELORS', 'MASTERS', 'PHD'],
    exercise: ['ACTIVE', 'SOMETIMES', 'RARELY', 'NEVER'],
    drinking: ['NEVER', 'RARELY', 'SOCIALLY', 'REGULARLY', 'SOBER'],
    smoking: ['NEVER', 'SOCIALLY', 'REGULARLY', 'TRYING_TO_QUIT'],
    kidsHas: ['NONE', 'HAS_KIDS'],
    kidsWants: ['WANTS', 'DOES_NOT_WANT', 'OPEN', 'NOT_SURE'],
    religion: [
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
    ],
    politics: ['LEFT', 'CENTRE_LEFT', 'CENTRE', 'CENTRE_RIGHT', 'RIGHT', 'APOLITICAL', 'OTHER', 'PREFER_NOT_TO_SAY'],
    starSign: [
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
    ],
  },
  interests: [
    ...interestsOf('outdoors', ['hiking', 'camping', 'cycling', 'beach', 'gardening', 'road_trips']),
    ...interestsOf('sport', ['running', 'gym', 'yoga', 'football', 'tennis', 'swimming', 'dancing']),
    ...interestsOf('food_drink', ['cooking', 'baking', 'coffee', 'wine', 'craft_beer', 'street_food', 'restaurants']),
    ...interestsOf('culture', ['museums', 'live_music', 'cinema', 'theatre', 'reading', 'photography', 'festivals']),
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
  ],
  lookingFor: [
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
  ],
  languages: [
    'nl', 'en', 'de', 'fr', 'es', 'it', 'pt', 'tr', 'ar', 'pl', 'ro', 'zh', 'hi', 'ru', 'uk', 'ja', 'ko', 'el', 'sv', 'da',
    'no', 'fi', 'cs', 'hu', 'bg', 'hr', 'sr', 'sk', 'sl', 'he', 'fa', 'ur', 'bn', 'id', 'vi', 'th', 'ms', 'sw', 'af', 'sq',
    'ku',
  ],
  limits: {
    interests: 5,
    lookingFor: 3,
    languages: 5,
    heightCm: { min: 100, max: 250 },
    jobTitle: 100,
    homeCity: 85,
  },
};
