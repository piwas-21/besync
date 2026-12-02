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
import {
  DEALBREAKER_KEYS,
  FILTER_ANY,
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
  type DiscoveryFeedQuery,
} from './discovery-filter-keys';

export * from './discovery-filter-keys';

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
