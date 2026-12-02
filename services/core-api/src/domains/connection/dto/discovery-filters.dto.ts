/**
 * Discover filters (T-118): optional query parameters of `GET /discovery/feed`.
 *
 * All free. Religion and politics are deliberately not query filters. List params are
 * comma-separated; the single value `ANY` switches that filter off. Anything unknown is a 400.
 *
 * T-208: more filters (interests, height, education, exercise, drinking, kids, looking for, star
 * sign, verified only) and `flexible`: the filter keys that are soft (matches rank first, others
 * follow) instead of strict (others are excluded).
 *
 * T-217: preferences are soft by default. `dealbreakers` (at most 3 preference keys, `ANY` alone =
 * none) names the strict ones; when it is given, every other active preference only ranks. Age and
 * distance stay strict (widened only by `runOut`). The same fields are the body of
 * `PUT /discovery/filters`, where the dealbreakers are also stored so they can be mutual.
 */

import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateBy,
  type ValidationArguments,
} from 'class-validator';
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

/** Mirrors the Prisma enum `DatingMode` (the "intention"). */
export const DATING_MODES = [
  'LONG_TERM_PARTNER',
  'LONG_TERM',
  'OPEN_TO_EITHER',
  'SHORT_TERM',
  'CASUAL',
  'FIGURING_OUT',
] as const;

export const FILTER_ANY = 'ANY';
export const FILTER_MIN_AGE = 18;
export const FILTER_MAX_AGE = 100;
/** 100 means "no limit" (the public distance is capped at 100 = "100+"). */
export const FILTER_MAX_DISTANCE_KM = 100;
export const MAX_INTENTIONS = 6;
export const MAX_LANGUAGES = 5;
export const MAX_FAMILY_PLANS = 4;
export const MAX_SMOKING = 4;
export const MAX_INTERESTS = 8;
export const MAX_EDUCATION = 5;
export const MAX_EXERCISE = 4;
export const MAX_DRINKING = 5;
export const MAX_KIDS = 2;
export const MAX_LOOKING_FOR = 6;
export const MAX_STAR_SIGNS = 12;
export const MAX_CANNABIS = 4;
/** At most this many dealbreakers, so the pool cannot collapse (T-217). */
export const MAX_DEALBREAKERS = 3;

/**
 * Filter keys that can be made flexible. `age`, `distance` and `height` cover their range; the
 * others are the list filters of the same name.
 */
export const FLEXIBLE_KEYS = [
  'age',
  'distance',
  'height',
  'intentions',
  'languages',
  'familyPlans',
  'smoking',
  'interests',
  'education',
  'exercise',
  'drinking',
  'kids',
  'lookingFor',
  'starSign',
  'cannabis',
  'verified',
] as const;
export type FlexibleKey = (typeof FLEXIBLE_KEYS)[number];

/** The preferences (everything but the basics, age and distance): the keys that can be a dealbreaker. */
export const DEALBREAKER_KEYS = FLEXIBLE_KEYS.filter(
  (k): k is Exclude<FlexibleKey, 'age' | 'distance'> => k !== 'age' && k !== 'distance'
);
export type DealbreakerKey = (typeof DEALBREAKER_KEYS)[number];

/** The parsed query, as the service sees it. */
export interface DiscoveryFeedQuery {
  minAge?: number;
  maxAge?: number;
  maxDistanceKm?: number;
  intentions?: string[];
  languages?: string[];
  familyPlans?: string[];
  smoking?: string[];
  interests?: string[];
  minHeightCm?: number;
  maxHeightCm?: number;
  education?: string[];
  exercise?: string[];
  drinking?: string[];
  kids?: string[];
  lookingFor?: string[];
  starSign?: string[];
  cannabis?: string[];
  verifiedOnly?: boolean;
  /** The soft keys. When absent they derive from `dealbreakers` (T-217). */
  flexible?: string[];
  /** The strict preference keys (T-217); every other active preference is soft when given. */
  dealbreakers?: string[];
  /** Widen age by up to 3 years and distance by up to 25 % when the strict set runs out. */
  runOut?: boolean;
  /** PUT only (T-228): preference keys whose saved value and dealbreaker are removed. */
  clear?: string[];
}

/** "a,b" or ["a,b", "c"] (repeated param) -> ["a", "b", "c"]; other types pass through. */
export function parseCsv(value: unknown): unknown {
  const parts: unknown[] = Array.isArray(value) ? value : [value];
  if (!parts.every((p): p is string => typeof p === 'string')) return value;
  return parts.flatMap((p) => (p as string).split(',')).map((p) => p.trim());
}

const anyOnlyAlone = () =>
  ValidateBy({
    name: 'anyOnlyAlone',
    validator: {
      validate: (value: unknown) =>
        !Array.isArray(value) || !value.includes(FILTER_ANY) || value.length === 1,
      defaultMessage: () => `${FILTER_ANY} cannot be combined with other values`,
    },
  });

function csvList(allowed: readonly string[], max: number, description: string) {
  return applyDecorators(
    ApiPropertyOptional({
      description: `${description} Comma-separated, max ${max}; "${FILTER_ANY}" alone switches the filter off.`,
      type: String,
      example: allowed.slice(0, 2).join(','),
    }),
    IsOptional(),
    Transform(({ value }) => parseCsv(value)),
    IsArray(),
    ArrayMaxSize(max),
    IsIn([...allowed, FILTER_ANY], { each: true }),
    anyOnlyAlone()
  );
}

export class DiscoveryFeedQueryDto implements DiscoveryFeedQuery {
  @ApiPropertyOptional({ minimum: FILTER_MIN_AGE, maximum: FILTER_MAX_AGE })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(FILTER_MIN_AGE)
  @Max(FILTER_MAX_AGE)
  minAge?: number;

  @ApiPropertyOptional({ minimum: FILTER_MIN_AGE, maximum: FILTER_MAX_AGE })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(FILTER_MIN_AGE)
  @Max(FILTER_MAX_AGE)
  @ValidateBy({
    name: 'maxAgeNotBelowMinAge',
    validator: {
      validate: (value: unknown, args?: ValidationArguments) => {
        const min = (args?.object as DiscoveryFeedQuery | undefined)?.minAge;
        return typeof value !== 'number' || typeof min !== 'number' || min <= value;
      },
      defaultMessage: () => 'maxAge must not be lower than minAge',
    },
  })
  maxAge?: number;

  @ApiPropertyOptional({
    description: 'Maximum distance in whole km (1-100). 100 means no limit.',
    minimum: 1,
    maximum: FILTER_MAX_DISTANCE_KM,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(FILTER_MAX_DISTANCE_KM)
  maxDistanceKm?: number;

  @csvList(DATING_MODES, MAX_INTENTIONS, 'Dating intentions (DatingMode).')
  intentions?: string[];

  @csvList(LANGUAGE_CODES, MAX_LANGUAGES, 'Language codes; matches when one is shared.')
  languages?: string[];

  @csvList(KIDS_PLANS, MAX_FAMILY_PLANS, 'Family plans (KidsPlan).')
  familyPlans?: string[];

  @csvList(SMOKING_HABITS, MAX_SMOKING, 'Smoking habits.')
  smoking?: string[];

  @csvList(INTEREST_KEYS, MAX_INTERESTS, 'Interests; matches when one is shared.')
  interests?: string[];

  @ApiPropertyOptional({
    minimum: PROFILE_LIMITS.heightCm.min,
    maximum: PROFILE_LIMITS.heightCm.max,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PROFILE_LIMITS.heightCm.min)
  @Max(PROFILE_LIMITS.heightCm.max)
  minHeightCm?: number;

  @ApiPropertyOptional({
    minimum: PROFILE_LIMITS.heightCm.min,
    maximum: PROFILE_LIMITS.heightCm.max,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(PROFILE_LIMITS.heightCm.min)
  @Max(PROFILE_LIMITS.heightCm.max)
  @ValidateBy({
    name: 'maxHeightNotBelowMinHeight',
    validator: {
      validate: (value: unknown, args?: ValidationArguments) => {
        const min = (args?.object as DiscoveryFeedQuery | undefined)?.minHeightCm;
        return typeof value !== 'number' || typeof min !== 'number' || min <= value;
      },
      defaultMessage: () => 'maxHeightCm must not be lower than minHeightCm',
    },
  })
  maxHeightCm?: number;

  @csvList(EDUCATION_LEVELS, MAX_EDUCATION, 'Education levels.')
  education?: string[];

  @csvList(EXERCISE_HABITS, MAX_EXERCISE, 'Exercise habits.')
  exercise?: string[];

  @csvList(DRINKING_HABITS, MAX_DRINKING, 'Drinking habits.')
  drinking?: string[];

  @csvList(KIDS_STATUSES, MAX_KIDS, 'Whether they have kids (KidsStatus).')
  kids?: string[];

  @csvList(
    LOOKING_FOR_KEYS,
    MAX_LOOKING_FOR,
    'Qualities they look for; matches when one is shared.'
  )
  lookingFor?: string[];

  @csvList(STAR_SIGNS, MAX_STAR_SIGNS, 'Star signs.')
  starSign?: string[];

  @csvList(CANNABIS_HABITS, MAX_CANNABIS, 'Cannabis habits.')
  cannabis?: string[];

  @ApiPropertyOptional({ description: 'Only people with the verified badge.' })
  @IsOptional()
  // Read the raw query value: implicit conversion would turn any non-empty string into true
  @Transform(({ obj, key }) => {
    const raw: unknown = (obj as Record<string, unknown>)[key];
    return raw === 'true' || raw === true ? true : raw === 'false' || raw === false ? false : raw;
  })
  @IsBoolean()
  verifiedOnly?: boolean;

  @csvList(
    FLEXIBLE_KEYS,
    FLEXIBLE_KEYS.length,
    'Filter keys that are flexible: matches rank first, the rest follow instead of being excluded. Wins over `dealbreakers`.'
  )
  flexible?: string[];

  @csvList(
    DEALBREAKER_KEYS,
    MAX_DEALBREAKERS,
    'Preference keys that are dealbreakers (strict, and mutual). Other preferences only rank.'
  )
  dealbreakers?: string[];

  @ApiPropertyOptional({
    description: 'Show others if the strict set runs out: age up to 3 years, distance up to 25 %.',
  })
  @IsOptional()
  @Transform(({ obj, key }) => {
    const raw: unknown = (obj as Record<string, unknown>)[key];
    return raw === 'true' || raw === true ? true : raw === 'false' || raw === false ? false : raw;
  })
  @IsBoolean()
  runOut?: boolean;

  @csvList(
    DEALBREAKER_KEYS,
    DEALBREAKER_KEYS.length,
    'PUT only: preference keys to remove (value and dealbreaker), also paused ones. Ignored by the feed and the count.'
  )
  clear?: string[];
}
