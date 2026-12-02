/**
 * Which Discover filters need Premium (T-228). The single source: every gate reads this list.
 * An empty list means everything is free and the behaviour is exactly as before T-228 (the
 * owner's veto path). Basics (age, distance, run-out), intentions, family plans, kids, languages
 * and verified-only stay free by decision; only preference keys can be listed.
 *
 * @module Connection/Discovery
 */

import {
  FILTER_ANY,
  type DealbreakerKey,
  type DiscoveryFeedQuery,
} from '../dto/discovery-filters.dto';

/** Only preference keys can be Premium, so age and distance can never be listed. */
export type PremiumableKey = DealbreakerKey;

/** The Advanced (Premium) filters, in the canonical key order. */
export const PREMIUM_FILTER_KEYS: readonly PremiumableKey[] = [
  'height',
  'lookingFor',
  'education',
  'exercise',
  'drinking',
  'smoking',
  'cannabis',
  'starSign',
  'interests',
];

/** Stable error code of the 403 a free caller gets when saving a Premium filter. */
export const PREMIUM_FILTER_ERROR_CODE = 'PREMIUM_FILTER_REQUIRED';

const QUERY_FIELDS: Record<DealbreakerKey, readonly (keyof DiscoveryFeedQuery)[]> = {
  height: ['minHeightCm', 'maxHeightCm'],
  verified: ['verifiedOnly'],
  intentions: ['intentions'],
  languages: ['languages'],
  familyPlans: ['familyPlans'],
  smoking: ['smoking'],
  interests: ['interests'],
  education: ['education'],
  exercise: ['exercise'],
  drinking: ['drinking'],
  kids: ['kids'],
  lookingFor: ['lookingFor'],
  starSign: ['starSign'],
  cannabis: ['cannabis'],
};

/** The query/body fields that carry one preference key. */
export const queryFieldsOf = (key: DealbreakerKey): readonly (keyof DiscoveryFeedQuery)[] =>
  QUERY_FIELDS[key];

const isRealList = (v: unknown): boolean =>
  Array.isArray(v) && v.length > 0 && !(v.length === 1 && v[0] === FILTER_ANY);

/** Does the query or body carry an active (not off, not empty) value for this key? */
export function hasActiveField(source: DiscoveryFeedQuery, key: DealbreakerKey): boolean {
  return QUERY_FIELDS[key].some((field) => {
    const value = source[field];
    return typeof value === 'number' || value === true || isRealList(value);
  });
}

/** Is this key Premium under the given list? */
export const isPremiumKey = (
  key: string,
  list: readonly PremiumableKey[] = PREMIUM_FILTER_KEYS
): key is PremiumableKey => (list as readonly string[]).includes(key);

export interface GatedQuery {
  query: DiscoveryFeedQuery;
  /** The Premium keys ignored from this query, in list order. */
  paused: PremiumableKey[];
}

/**
 * For a caller without Premium: the query without Premium values, Premium dealbreakers and soft
 * marks, plus the keys that were ignored. Premium callers and an empty list pass unchanged. Pure.
 */
export function gateQuery(
  query: DiscoveryFeedQuery,
  isPremium: boolean,
  list: readonly PremiumableKey[] = PREMIUM_FILTER_KEYS
): GatedQuery {
  if (isPremium || list.length === 0) return { query, paused: [] };
  const asked = new Set(query.dealbreakers ?? []);
  const paused = list.filter((key) => hasActiveField(query, key) || asked.has(key));
  const out: DiscoveryFeedQuery = { ...query };
  for (const key of list) {
    for (const field of QUERY_FIELDS[key]) delete out[field];
  }
  if (query.dealbreakers !== undefined) {
    const kept = query.dealbreakers.filter((k) => !isPremiumKey(k, list));
    out.dealbreakers = kept.length > 0 ? kept : [FILTER_ANY];
  }
  if (query.flexible !== undefined) {
    out.flexible = query.flexible.filter((k) => !isPremiumKey(k, list));
  }
  return { query: out, paused };
}
