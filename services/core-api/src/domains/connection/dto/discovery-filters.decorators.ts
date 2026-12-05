/**
 * Decorator bundles of the Discover filter query (T-118): the same validators and transformers
 * the DTO used inline, in the same order, so validation errors are unchanged.
 *
 * @module Connection/Discovery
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
import { FILTER_ANY, type DiscoveryFeedQuery } from './discovery-filter-keys';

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

export function csvList(allowed: readonly string[], max: number, description: string) {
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

/** The upper bound of a pair: invalid when the lower bound (`minKey`) is higher. */
export interface NotBelow {
  name: string;
  minKey: 'minAge' | 'minHeightCm';
  message: string;
}

const notBelowMin = ({ name, minKey, message }: NotBelow) =>
  ValidateBy({
    name,
    validator: {
      validate: (value: unknown, args?: ValidationArguments) => {
        const min = (args?.object as DiscoveryFeedQuery | undefined)?.[minKey];
        return typeof value !== 'number' || typeof min !== 'number' || min <= value;
      },
      defaultMessage: () => message,
    },
  });

/** An optional whole number within [min, max]; decorators are listed in the order they apply. */
export function intRange(
  min: number,
  max: number,
  options: { description?: string; notBelow?: NotBelow } = {}
) {
  const { description, notBelow } = options;
  return applyDecorators(
    ...(notBelow ? [notBelowMin(notBelow)] : []),
    Max(max),
    Min(min),
    IsInt(),
    Type(() => Number),
    IsOptional(),
    ApiPropertyOptional({ ...(description ? { description } : {}), minimum: min, maximum: max })
  );
}

/** An optional boolean; reads the raw query value: implicit conversion would make any string true. */
export function boolFlag(description: string) {
  return applyDecorators(
    IsBoolean(),
    Transform(({ obj, key }) => {
      const raw: unknown = (obj as Record<string, unknown>)[key];
      if (raw === 'true' || raw === true) return true;
      return raw === 'false' || raw === false ? false : raw;
    }),
    IsOptional(),
    ApiPropertyOptional({ description })
  );
}
