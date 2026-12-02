import type { FilterAccess } from '../../../api/discover';
import { isPrefSet } from './model';
import { ANY, MAX_DEALBREAKERS, PREF_KEYS, type FilterDraft, type FilterOverrides, type PrefKey } from './types';

/** The 403 code of PUT /discovery/filters when a Premium value or dealbreaker was sent without Premium. */
export const PREMIUM_FILTER_REQUIRED = 'PREMIUM_FILTER_REQUIRED';

/** True for that refusal: the app drops its pending change, re-reads the account and never retries. */
export const isPremiumRequired = (error: unknown): boolean =>
  (error as { response?: { data?: { code?: unknown } } } | null)?.response?.data?.code === PREMIUM_FILTER_REQUIRED;

/** Before the server has answered (and on an older server): nothing is Premium, nothing is locked (AC-M2). */
export const NO_ACCESS: FilterAccess = { premiumKeys: [], premium: false };

/** The Advanced rows in screen order: the preferences the server marks Premium (the sheet splits only when any). */
export const advancedKeys = (access: FilterAccess): readonly PrefKey[] =>
  PREF_KEYS.filter((key) => access.premiumKeys.includes(key));

/** A Premium filter this person cannot use now: their Premium is not active (the server's flag). */
export const isGated = (access: FilterAccess, key: PrefKey): boolean =>
  !access.premium && access.premiumKeys.includes(key);

const gatedKeys = (access: FilterAccess): readonly PrefKey[] => PREF_KEYS.filter((key) => isGated(access, key));

/** The override fields that carry one preference. */
function fieldsOf(key: PrefKey): readonly string[] {
  if (key === 'height') return ['minHeightCm', 'maxHeightCm'];
  if (key === 'verified') return ['verifiedOnly'];
  return [key];
}

/** True when the overrides hold a value or a dealbreaker for this preference. */
export function isStored(overrides: FilterOverrides, key: PrefKey): boolean {
  const record = overrides as Record<string, unknown>;
  const valued = fieldsOf(key).some((field) => {
    const value = record[field];
    if (Array.isArray(value)) return value.some((item) => item !== ANY);
    return value !== undefined && value !== false;
  });
  return valued || (overrides.dealbreakers ?? []).includes(key);
}

/**
 * The paused keys removed since the account last confirmed a save: the earlier ones plus this
 * change's own, minus any the person set again meanwhile (the new overrides hold a value for it).
 */
export function accumulateClears(
  before: readonly string[],
  next: FilterOverrides,
  cleared: readonly string[],
): string[] {
  const kept = before.filter((key) => !isStored(next, key as PrefKey));
  return [...new Set([...kept, ...cleared])];
}

/** The overrides without these preferences: their values and their dealbreakers. */
export function dropPrefs(overrides: FilterOverrides, keys: readonly PrefKey[]): FilterOverrides {
  if (keys.length === 0) return overrides;
  const next: Record<string, unknown> = { ...overrides };
  for (const key of keys) for (const field of fieldsOf(key)) delete next[field];
  if (overrides.dealbreakers) next.dealbreakers = overrides.dealbreakers.filter((k) => !keys.includes(k as PrefKey));
  return next as FilterOverrides;
}

/**
 * The paused values an account answer kept that the screen lost (a Reset a newer change overtook):
 * only Premium preferences this person cannot use now come back, because those are never sent
 * without Premium and so the screen is the one out of date. A key removed since stays removed, and
 * every other value is the newer change's own. Dealbreakers follow the server (mergeDealbreakers):
 * the paused ones keep their slots, the own ones fill the rest of the 3. Returns `now` when nothing comes back.
 */
export function withKeptPaused(
  now: FilterOverrides,
  kept: FilterOverrides,
  removed: readonly string[],
  access: FilterAccess,
): FilterOverrides {
  const back = PREF_KEYS.filter(
    (key) => isGated(access, key) && isStored(kept, key) && !isStored(now, key) && !removed.includes(key),
  );
  if (back.length === 0) return now;
  const record = kept as Record<string, unknown>;
  const values = Object.fromEntries(back.flatMap((key) => fieldsOf(key).filter((f) => f in record).map((f) => [f, record[f]])));
  const paused = (kept.dealbreakers ?? []).filter((key) => back.includes(key as PrefKey));
  const own = (now.dealbreakers ?? []).filter((key) => !paused.includes(key));
  const dealbreakers = [...own.slice(0, MAX_DEALBREAKERS - paused.length), ...paused];
  return { ...now, ...values, ...(dealbreakers.length > 0 ? { dealbreakers } : {}) } as FilterOverrides;
}

/** Premium preferences that are saved but paused: the person has no Premium right now. */
export function pausedPrefs(overrides: FilterOverrides, access: FilterAccess): readonly PrefKey[] {
  return gatedKeys(access).filter((key) => isStored(overrides, key));
}

/**
 * What goes on the wire (the feed, the count and the save): a person without Premium never sends a
 * Premium value or a Premium dealbreaker. The server keeps what is saved (T-228).
 */
export function toWire(overrides: FilterOverrides, access: FilterAccess): FilterOverrides {
  return dropPrefs(overrides, gatedKeys(access));
}

/** How many Advanced filters narrow the deck in this draft: the number on the Advanced segment. */
export const advancedActiveCount = (draft: FilterDraft, keys: readonly PrefKey[]): number =>
  keys.filter((key) => isPrefSet(draft, key)).length;
