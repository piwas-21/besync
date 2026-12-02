/**
 * What a caller without Premium may save (T-228). Pure, so the rules are testable without a
 * database. Saved Premium values are never wiped by a free caller: the app sends the full body
 * without them, so "absent" keeps the stored value. Only an explicit switch-off (`ANY` or a key
 * in `clear`) removes one; an unchanged value is accepted (an old pending sync); anything else
 * on a Premium key is refused.
 *
 * @module Connection/Discovery
 */

import { ForbiddenException } from '@nestjs/common';
import {
  FILTER_ANY,
  MAX_DEALBREAKERS,
  type DealbreakerKey,
  type DiscoveryFeedQuery,
} from '../dto/discovery-filters.dto';
import {
  PREMIUM_FILTER_ERROR_CODE,
  PREMIUM_FILTER_KEYS,
  hasActiveField,
  queryFieldsOf,
  type PremiumableKey,
} from '../config/filter-tiers';
import { hasValue } from './filter-settings-values';
import { storedDealbreakers } from './mutual-dealbreakers';

export interface StoredSettings {
  filters: Record<string, unknown>;
  dealbreakers: readonly string[];
}

/** The 403 for an active Premium value or dealbreaker from a caller without Premium. */
export class PremiumFilterRequiredException extends ForbiddenException {
  constructor(keys: readonly string[]) {
    super({
      statusCode: 403,
      error: 'Forbidden',
      message: 'Premium is required for these filters',
      code: PREMIUM_FILTER_ERROR_CODE,
      keys: [...keys],
    });
  }
}

const sameSet = (a: unknown, b: unknown): boolean =>
  Array.isArray(a) &&
  Array.isArray(b) &&
  new Set(a).size === new Set(b).size &&
  a.every((v) => b.includes(v));

/** Is the body's value for this key the one already stored? */
function isUnchanged(
  body: DiscoveryFeedQuery,
  stored: Record<string, unknown>,
  key: DealbreakerKey
): boolean {
  return queryFieldsOf(key).every((field) => {
    const given = body[field];
    const had = stored[field];
    return Array.isArray(given) ? sameSet(given, had) : (given ?? undefined) === had;
  });
}

const isSwitchedOff = (body: DiscoveryFeedQuery, key: DealbreakerKey): boolean =>
  queryFieldsOf(key).some((field) => {
    const v = body[field];
    return Array.isArray(v) && v.length === 1 && v[0] === FILTER_ANY;
  });

export interface FreeSave {
  /** The body without Premium values and Premium dealbreakers (safe to store as it is). */
  body: DiscoveryFeedQuery;
  /** The stored Premium values that stay (paused), by stored field name. */
  keptFilters: Record<string, unknown>;
  /** The stored Premium dealbreakers that stay. */
  keptDealbreakers: DealbreakerKey[];
}

/**
 * The body of a caller without Premium, checked against what is stored. Throws
 * {@link PremiumFilterRequiredException} for every Premium key that gets a new active value or a
 * new dealbreaker.
 */
export function applyFreeSave(
  body: DiscoveryFeedQuery,
  stored: StoredSettings,
  list: readonly PremiumableKey[] = PREMIUM_FILTER_KEYS
): FreeSave {
  const clear = new Set(body.clear ?? []);
  const storedBreakers = new Set(storedDealbreakers(stored));
  const refused: PremiumableKey[] = [];
  const out: DiscoveryFeedQuery = { ...body };
  const keptFilters: Record<string, unknown> = {};
  const keptDealbreakers: DealbreakerKey[] = [];
  const bodyBreakers = new Set(body.dealbreakers ?? []);

  for (const key of list) {
    const off = clear.has(key) || isSwitchedOff(body, key);
    const active = !off && hasActiveField(body, key);
    const asksBreaker = !off && bodyBreakers.has(key);
    if (active && !isUnchanged(body, stored.filters, key)) refused.push(key);
    else if (asksBreaker && !storedBreakers.has(key)) refused.push(key);
    for (const field of queryFieldsOf(key)) delete out[field];
    if (off) continue;
    if (hasValue(stored.filters, key)) {
      for (const field of queryFieldsOf(key)) {
        if (stored.filters[field] !== undefined) keptFilters[field] = stored.filters[field];
      }
      if (storedBreakers.has(key)) keptDealbreakers.push(key);
    }
  }
  if (refused.length > 0) throw new PremiumFilterRequiredException(refused);
  if (body.dealbreakers !== undefined) {
    out.dealbreakers = body.dealbreakers.filter((k) => !list.some((p) => p === k));
  }
  return { body: out, keptFilters, keptDealbreakers };
}

/** The body without the keys named in `clear` (value fields and dealbreaker), for any caller. */
export function applyClear(body: DiscoveryFeedQuery): DiscoveryFeedQuery {
  if (!body.clear || body.clear.length === 0) return body;
  const out: DiscoveryFeedQuery = { ...body };
  for (const key of body.clear as DealbreakerKey[]) {
    for (const field of queryFieldsOf(key) ?? []) delete out[field];
  }
  if (body.dealbreakers)
    out.dealbreakers = body.dealbreakers.filter((k) => !body.clear?.includes(k));
  return out;
}

/** Body dealbreakers first, then the kept paused ones, unique, at most {@link MAX_DEALBREAKERS}. */
export const mergeDealbreakers = (
  stored: readonly DealbreakerKey[],
  kept: readonly DealbreakerKey[]
): DealbreakerKey[] => Array.from(new Set([...stored, ...kept])).slice(0, MAX_DEALBREAKERS);

/** The Premium keys with a stored value or dealbreaker. Empty for a Premium caller. */
export function pausedKeys(
  stored: StoredSettings,
  isPremium: boolean,
  list: readonly PremiumableKey[] = PREMIUM_FILTER_KEYS
): PremiumableKey[] {
  if (isPremium) return [];
  const breakers = new Set(storedDealbreakers(stored));
  return list.filter((key) => hasValue(stored.filters, key) || breakers.has(key));
}

/** Only the stored Premium values and dealbreakers (what a reset without Premium keeps), or null. */
export function pausedOnly(
  stored: StoredSettings,
  list: readonly PremiumableKey[] = PREMIUM_FILTER_KEYS
): { filters: Record<string, unknown>; dealbreakers: DealbreakerKey[] } | null {
  const breakers = new Set(storedDealbreakers(stored));
  const filters: Record<string, unknown> = {};
  const dealbreakers: DealbreakerKey[] = [];
  for (const key of list) {
    if (!hasValue(stored.filters, key)) continue;
    for (const field of queryFieldsOf(key)) {
      if (stored.filters[field] !== undefined) filters[field] = stored.filters[field];
    }
    if (breakers.has(key)) dealbreakers.push(key);
  }
  return Object.keys(filters).length > 0 ? { filters, dealbreakers } : null;
}
