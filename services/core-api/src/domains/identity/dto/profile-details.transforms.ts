/**
 * Transforms of the profile details v1 DTO (T-114). They read the RAW value (`obj[key]`) so a
 * wrong type is rejected by the validators instead of being coerced by implicit conversion.
 *
 * @module Identity/Profile
 */

import { Transform } from 'class-transformer';
import { cleanLikeText } from '../../connection/dto/discovery.dto';

type RawSource = { obj: Record<string, unknown>; key: string };

/** Single-line text: cleaned, whitespace collapsed; empty after cleaning means "clear" (null). */
export function cleanProfileText(value: unknown): unknown {
  if (value === undefined || value === null) return value;
  const cleaned = cleanLikeText(value);
  if (cleaned === undefined) return null;
  return typeof cleaned === 'string' ? cleaned.replaceAll(/\s+/g, ' ') : cleaned;
}

/** List of keys: strings are trimmed (and optionally lowercased); `null` and `[]` both clear. */
export function cleanKeyList(value: unknown, lowercase: boolean): unknown {
  if (!Array.isArray(value)) return value;
  return value.map((item) => {
    if (typeof item !== 'string') return item;
    const trimmed = item.trim();
    return lowercase ? trimmed.toLowerCase() : trimmed;
  });
}

export const RawText = () =>
  Transform(({ obj, key }: RawSource) => cleanProfileText(obj[key]), { toClassOnly: true });
export const RawKeys = (lowercase: boolean) =>
  Transform(({ obj, key }: RawSource) => cleanKeyList(obj[key], lowercase), { toClassOnly: true });
export const RawValue = () =>
  Transform(({ obj, key }: RawSource) => obj[key], { toClassOnly: true });
