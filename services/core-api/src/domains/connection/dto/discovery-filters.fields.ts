/**
 * The decorators of each Discover filter field (T-118, T-208, T-217), keyed by field name.
 * `DiscoveryFeedQueryDto` applies them as `@Field.minAge()`.
 *
 * @module Connection/Discovery
 */

import {
  CANNABIS_HABITS,
  DRINKING_HABITS,
  EDUCATION_LEVELS,
  EXERCISE_HABITS,
  INTEREST_KEYS,
  KIDS_PLANS,
  KIDS_STATUSES,
  LANGUAGE_CODES,
  LOOKING_FOR_KEYS,
  PROFILE_LIMITS,
  SMOKING_HABITS,
  STAR_SIGNS,
} from '../../identity/constants/profile-options';
import {
  DEALBREAKER_KEYS,
  FILTER_MAX_AGE,
  FILTER_MAX_DISTANCE_KM,
  FILTER_MIN_AGE,
  FLEXIBLE_KEYS,
  MAX_CANNABIS,
  MAX_DEALBREAKERS,
  MAX_DRINKING,
  MAX_EDUCATION,
  MAX_EXERCISE,
  MAX_FAMILY_PLANS,
  MAX_INTENTIONS,
  MAX_INTERESTS,
  MAX_KIDS,
  MAX_LANGUAGES,
  MAX_LOOKING_FOR,
  MAX_SMOKING,
  MAX_STAR_SIGNS,
  DATING_MODES,
} from './discovery-filter-keys';
import { boolFlag, csvList, intRange } from './discovery-filters.decorators';

const { heightCm } = PROFILE_LIMITS;

export const Field = {
  minAge: () => intRange(FILTER_MIN_AGE, FILTER_MAX_AGE),
  maxAge: () =>
    intRange(FILTER_MIN_AGE, FILTER_MAX_AGE, {
      notBelow: {
        name: 'maxAgeNotBelowMinAge',
        minKey: 'minAge',
        message: 'maxAge must not be lower than minAge',
      },
    }),
  maxDistanceKm: () =>
    intRange(1, FILTER_MAX_DISTANCE_KM, {
      description: 'Maximum distance in whole km (1-100). 100 means no limit.',
    }),
  minHeightCm: () => intRange(heightCm.min, heightCm.max),
  maxHeightCm: () =>
    intRange(heightCm.min, heightCm.max, {
      notBelow: {
        name: 'maxHeightNotBelowMinHeight',
        minKey: 'minHeightCm',
        message: 'maxHeightCm must not be lower than minHeightCm',
      },
    }),
  intentions: () => csvList(DATING_MODES, MAX_INTENTIONS, 'Dating intentions (DatingMode).'),
  languages: () =>
    csvList(LANGUAGE_CODES, MAX_LANGUAGES, 'Language codes; matches when one is shared.'),
  familyPlans: () => csvList(KIDS_PLANS, MAX_FAMILY_PLANS, 'Family plans (KidsPlan).'),
  smoking: () => csvList(SMOKING_HABITS, MAX_SMOKING, 'Smoking habits.'),
  interests: () => csvList(INTEREST_KEYS, MAX_INTERESTS, 'Interests; matches when one is shared.'),
  education: () => csvList(EDUCATION_LEVELS, MAX_EDUCATION, 'Education levels.'),
  exercise: () => csvList(EXERCISE_HABITS, MAX_EXERCISE, 'Exercise habits.'),
  drinking: () => csvList(DRINKING_HABITS, MAX_DRINKING, 'Drinking habits.'),
  kids: () => csvList(KIDS_STATUSES, MAX_KIDS, 'Whether they have kids (KidsStatus).'),
  lookingFor: () =>
    csvList(
      LOOKING_FOR_KEYS,
      MAX_LOOKING_FOR,
      'Qualities they look for; matches when one is shared.'
    ),
  starSign: () => csvList(STAR_SIGNS, MAX_STAR_SIGNS, 'Star signs.'),
  cannabis: () => csvList(CANNABIS_HABITS, MAX_CANNABIS, 'Cannabis habits.'),
  verifiedOnly: () => boolFlag('Only people with the verified badge.'),
  flexible: () =>
    csvList(
      FLEXIBLE_KEYS,
      FLEXIBLE_KEYS.length,
      'Filter keys that are flexible: matches rank first, the rest follow instead of being excluded. Wins over `dealbreakers`.'
    ),
  dealbreakers: () =>
    csvList(
      DEALBREAKER_KEYS,
      MAX_DEALBREAKERS,
      'Preference keys that are dealbreakers (strict, and mutual). Other preferences only rank.'
    ),
  runOut: () =>
    boolFlag('Show others if the strict set runs out: age up to 3 years, distance up to 25 %.'),
  clear: () =>
    csvList(
      DEALBREAKER_KEYS,
      DEALBREAKER_KEYS.length,
      'PUT only: preference keys to remove (value and dealbreaker), also paused ones. Ignored by the feed and the count.'
    ),
};
