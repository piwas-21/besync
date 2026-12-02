/**
 * Discovery filters API (T-217, T-228): the filter shapes the feed takes, their query form, and the
 * calls that count, read, save and reset the filters saved on the account. `discoveryApi` in
 * ./discover spreads `filtersApi`, so callers keep using `discoveryApi.*`.
 */

import apiClient from './client';

/** The list filters (comma-separated in the query; `['ANY']` turns one off). Same keys as the server. */
export const FEED_LIST_KEYS = [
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
] as const;

export type ListFilters<T> = { [K in (typeof FEED_LIST_KEYS)[number]]?: T };

/** The filters the app sends: only what the person set. A list of `['ANY']` turns that filter off. */
export interface FeedFilterParams extends ListFilters<readonly string[]> {
  minAge?: number;
  maxAge?: number;
  maxDistanceKm?: number;
  minHeightCm?: number;
  maxHeightCm?: number;
  verifiedOnly?: boolean;
  /** Up to 3 preference keys that are strict and mutual; the other preferences only rank (T-217). */
  dealbreakers?: readonly string[];
  /** Show others if the strict set runs out: age up to 3 years, distance up to 25 %. */
  runOut?: boolean;
}

/** The answer of GET /discovery/filters/count (T-217): rounded, capped, never a single profile. */
export interface FilterCount {
  /** Rounded up to a multiple of 5; 50 when `capped`; null when `few`. */
  count: number | null;
  /** Fewer than 5 people: one bucket, so 0 and 1 cannot be told apart. */
  few?: true;
  capped: boolean;
  /** When the count is low: the dealbreaker whose removal adds the most people. */
  advice?: { key: string; adds: number; atLeast: boolean };
  /** Premium filter keys the server ignored for this count (no Premium). */
  paused?: string[];
}

/** Which filters are Premium and whether this person has Premium (T-228): the server decides, the app never guesses. */
export interface FilterAccess {
  premiumKeys: readonly string[];
  premium: boolean;
}

/** The saved settings (GET/PUT/DELETE /discovery/filters): the same values as the feed, as JSON. */
export interface SavedFilterSettings {
  filters: FeedFilterParams;
  dealbreakers: string[];
  runOut: boolean;
  /** Null when nothing was saved yet. */
  updatedAt: string | null;
  /** The old Vault was just moved in and the one-time notice was not shown yet (T-222). */
  migratedFromVault?: boolean;
  /** The Premium filter keys (T-228). Absent on older servers: nothing is Premium. */
  premiumKeys?: string[];
  /** The person has Premium now, by the server's own check. */
  premium?: boolean;
  /** Premium keys with a saved value or dealbreaker that is paused because Premium is not active. */
  paused?: string[];
}

/** Query params of GET /discovery/feed: only set filters, lists as comma-separated text. */
export function serializeFeedParams(filters?: FeedFilterParams): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (!filters) return out;
  for (const key of ['minAge', 'maxAge', 'maxDistanceKm', 'minHeightCm', 'maxHeightCm'] as const) {
    const value = filters[key];
    if (value !== undefined) out[key] = value;
  }
  for (const key of FEED_LIST_KEYS) {
    const list = filters[key];
    if (list && list.length > 0) out[key] = list.join(',');
  }
  if (filters.verifiedOnly === true) out.verifiedOnly = 'true';
  // An explicit list (even an empty one: ANY) switches preferences to soft-by-default
  if (filters.dealbreakers) {
    out.dealbreakers = filters.dealbreakers.length > 0 ? filters.dealbreakers.join(',') : 'ANY';
  }
  if (filters.runOut === true) out.runOut = 'true';
  return out;
}

export const filtersApi = {
  /** "Show N people": the approximate count for a filter set (T-217). */
  countFilters: async (filters?: FeedFilterParams, signal?: AbortSignal): Promise<FilterCount> => {
    const response = await apiClient.get<FilterCount>('/discovery/filters/count', {
      params: serializeFeedParams(filters),
      signal,
    });
    return response.data;
  },

  /** The filters saved on the account (T-217). */
  getFilterSettings: async (): Promise<SavedFilterSettings> => {
    const response = await apiClient.get<SavedFilterSettings>('/discovery/filters');
    return response.data;
  },

  /**
   * Replace the saved filters; the server keeps at most 3 dealbreakers. A person without Premium
   * never sends Premium values: `clear` names the paused keys they removed (T-228).
   */
  saveFilterSettings: async (filters: FeedFilterParams, clear?: readonly string[]): Promise<SavedFilterSettings> => {
    const body = clear && clear.length > 0 ? { ...filters, clear } : filters;
    const response = await apiClient.put<SavedFilterSettings>('/discovery/filters', body);
    return response.data;
  },

  /** The "we moved your Vault preferences" line was shown: never show it again. */
  acknowledgeVaultNotice: async (): Promise<void> => {
    await apiClient.post('/discovery/filters/notice-ack');
  },

  /**
   * Reset the saved filters. The server answers with what stands afterwards: without Premium the
   * paused Premium values stay (a non-null `updatedAt`). Undefined from a server that answers empty.
   */
  resetFilterSettings: async (): Promise<SavedFilterSettings | undefined> => {
    const response = await apiClient.delete<SavedFilterSettings | ''>('/discovery/filters');
    const data = response.data;
    return data && typeof data === 'object' && 'filters' in data ? data : undefined;
  },
};
