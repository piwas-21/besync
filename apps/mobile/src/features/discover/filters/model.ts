import type { FeedFiltersView, FilterSource } from '../../../api/discover';
import {
  AGE_MAX,
  AGE_MIN,
  ANY,
  DISTANCE_MAX,
  LIST_KEYS,
  type FilterDraft,
  type FilterOverrides,
  type FilterView,
} from './types';

const withoutAny = (list: readonly string[] | undefined): readonly string[] =>
  list ? list.filter((value) => value !== ANY) : [];

/** Source of the age filter: the server may report it under either bound or one `age` key. */
const ageSource = (sources: FilterView['sources']): FilterSource | undefined =>
  sources.minAge ?? sources.maxAge ?? sources.age;

/**
 * The filters in effect: the server's answer (it already merged the Vault) wins; before the first
 * answer, or on an older server without `filters`, the person's own overrides stand in.
 */
export function mergeFilters(overrides: FilterOverrides, server?: FeedFiltersView): FilterView {
  const from: FilterOverrides = server ?? overrides;
  const draft: FilterDraft = {
    minAge: from.minAge ?? AGE_MIN,
    maxAge: from.maxAge ?? AGE_MAX,
    maxDistanceKm: from.maxDistanceKm ?? DISTANCE_MAX,
    intentions: withoutAny(from.intentions),
    languages: withoutAny(from.languages),
    familyPlans: withoutAny(from.familyPlans),
    smoking: withoutAny(from.smoking),
  };
  const sources: Partial<Record<string, FilterSource>> = { ...(server?.sources ?? {}) };
  if (!server) {
    for (const key of Object.keys(overrides)) sources[key] = 'query';
  }
  return { draft, sources, distanceUnavailable: server?.distanceUnavailable === true };
}

/** How many filters really narrow the deck (a full age range or "No limit" does not count). */
export function activeFilterCount(view: FilterView): number {
  const { draft } = view;
  let count = 0;
  if (draft.minAge > AGE_MIN || draft.maxAge < AGE_MAX) count += 1;
  if (draft.maxDistanceKm < DISTANCE_MAX && !view.distanceUnavailable) count += 1;
  for (const key of LIST_KEYS) if (draft[key].length > 0) count += 1;
  return count;
}

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((value) => b.includes(value));

/** True when the Vault contributes this key (age: either bound). */
export const isFromVault = (view: FilterView, key: string): boolean =>
  (key === 'minAge' || key === 'maxAge' ? ageSource(view.sources) : view.sources[key]) === 'vault';

/**
 * Turns the sheet's draft into the new overrides. Only what the person changed becomes an override:
 * an untouched field keeps what it had (so a Vault value stays the Vault's). Back at "no filter"
 * the override is dropped, unless the Vault has a value that must be overridden (lists send ANY,
 * ages and distance send the full range).
 */
/**
 * Lists the Vault can also fill. Clearing one says ANY only while the Vault is what is in effect
 * (source "vault"): then ANY is the only way to switch it off. Clearing the person's own value
 * drops the override instead, so no ANY sticks (and Reset stays hidden) when the Vault has nothing;
 * a Vault value underneath would then show as "From your Vault" and can be cleared from there.
 */
const VAULT_LISTS: readonly string[] = ['intentions', 'smoking'];

export function draftToOverrides(previous: FilterOverrides, view: FilterView, draft: FilterDraft): FilterOverrides {
  const next: Record<string, unknown> = { ...previous };
  const scalars = [
    ['minAge', AGE_MIN],
    ['maxAge', AGE_MAX],
    ['maxDistanceKm', DISTANCE_MAX],
  ] as const;
  for (const [key, neutral] of scalars) {
    if (draft[key] === view.draft[key]) continue;
    // Age may sit over a Vault value (the person could have moved it before): neutral is sent, not dropped.
    if (draft[key] === neutral && key === 'maxDistanceKm') delete next[key];
    else next[key] = draft[key];
  }
  for (const key of LIST_KEYS) {
    if (sameSet(draft[key], view.draft[key])) continue;
    if (draft[key].length > 0) next[key] = [...draft[key]];
    else if (VAULT_LISTS.includes(key) && isFromVault(view, key)) next[key] = [ANY];
    else delete next[key];
  }
  return next as FilterOverrides;
}

export const toggleValue = (list: readonly string[], value: string): readonly string[] =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

/** The age range after one bound moved: the other bound is pushed along so min never passes max. */
export function moveAge(draft: FilterDraft, bound: 'minAge' | 'maxAge', value: number): FilterDraft {
  const clamped = Math.min(AGE_MAX, Math.max(AGE_MIN, Math.round(value)));
  if (bound === 'minAge') return { ...draft, minAge: clamped, maxAge: Math.max(draft.maxAge, clamped) };
  return { ...draft, maxAge: clamped, minAge: Math.min(draft.minAge, clamped) };
}
