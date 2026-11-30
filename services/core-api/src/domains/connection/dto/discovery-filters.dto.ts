/**
 * Discover filters (T-118): optional query parameters of `GET /discovery/feed`.
 *
 * All free. Religion and politics are deliberately not filterable. List params are
 * comma-separated; the single value `ANY` switches that filter off (and so also overrides the
 * Vault fallback). Anything unknown is a 400.
 */

import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
  ValidateBy,
  type ValidationArguments,
} from 'class-validator';
import {
  KIDS_PLANS,
  LANGUAGE_CODES,
  SMOKING_HABITS,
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

/** The parsed query, as the service sees it. */
export interface DiscoveryFeedQuery {
  minAge?: number;
  maxAge?: number;
  maxDistanceKm?: number;
  intentions?: string[];
  languages?: string[];
  familyPlans?: string[];
  smoking?: string[];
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
}
