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
  isPremiumKey,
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

const isOff = (body: DiscoveryFeedQuery, key: PremiumableKey): boolean =>
  (body.clear as readonly string[] | undefined)?.includes(key) === true || isSwitchedOff(body, key);

/** Does the body give this Premium key a new active value or a new dealbreaker? */
function isRefused(
  body: DiscoveryFeedQuery,
  stored: StoredSettings,
  storedBreakers: ReadonlySet<string>,
  key: PremiumableKey
): boolean {
  if (isOff(body, key)) return false;
  const newValue = hasActiveField(body, key) && !isUnchanged(body, stored.filters, key);
  const newBreaker = body.dealbreakers?.includes(key) === true && !storedBreakers.has(key);
  return newValue || newBreaker;
}

const withoutFields = (
  body: DiscoveryFeedQuery,
  list: readonly PremiumableKey[]
): DiscoveryFeedQuery => {
  const out: DiscoveryFeedQuery = { ...body };
  for (const key of list) {
    for (const field of queryFieldsOf(key)) delete out[field];
  }
  if (body.dealbreakers !== undefined) {
    out.dealbreakers = body.dealbreakers.filter((k) => !isPremiumKey(k, list));
  }
  return out;
};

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
  const storedBreakers = new Set(storedDealbreakers(stored));
  const refused = list.filter((key) => isRefused(body, stored, storedBreakers, key));
  if (refused.length > 0) throw new PremiumFilterRequiredException(refused);
  const kept = pausedOnly(
    stored,
    list.filter((key) => !isOff(body, key))
  );
  return {
    body: withoutFields(body, list),
    keptFilters: kept?.filters ?? {},
    keptDealbreakers: kept?.dealbreakers ?? [],
  };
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

/**
 * The dealbreakers to store for a caller without Premium, at most {@link MAX_DEALBREAKERS}. The
 * kept paused Premium ones keep their slots (they are lost for good if dropped: the strict
 * setting would be gone on renewal); the body's dealbreakers fill the slots left, in order. To
 * free a slot on purpose the caller sends the key in `clear`. Body ones are listed first.
 */
export const mergeDealbreakers = (
  fromBody: readonly DealbreakerKey[],
  kept: readonly DealbreakerKey[]
): DealbreakerKey[] => {
  const paused = Array.from(new Set(kept)).slice(0, MAX_DEALBREAKERS);
  const room = MAX_DEALBREAKERS - paused.length;
  const own = Array.from(new Set(fromBody)).filter((k) => !paused.includes(k));
  return [...own.slice(0, room), ...paused];
};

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
