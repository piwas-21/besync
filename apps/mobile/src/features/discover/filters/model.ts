import type { FeedFiltersView, FilterSource } from '../../../api/discover';
import type { VaultHint } from './vaultHint';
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
 * Lists the Vault can also fill (see `mustSayAny`).
 */
const VAULT_LISTS: readonly string[] = ['intentions', 'smoking'];

/**
 * The server keeps no state: an omitted list falls back to the Vault, only ANY switches it off. So a
 * cleared list says ANY when the Vault is in effect, when the real Vault has a value for it, or when
 * that is unknown (null: safe, the person asked for no filter). Otherwise the override is dropped.
 */
function mustSayAny(key: string, view: FilterView, vault: VaultHint | null): boolean {
  if (!VAULT_LISTS.includes(key)) return false;
  return isFromVault(view, key) || vault === null || vault[key as keyof VaultHint];
}

/** True when the draft empties a list the Vault can also fill (the apply then needs the Vault state). */
export const clearsVaultList = (view: FilterView, draft: FilterDraft): boolean =>
  (['intentions', 'smoking'] as const).some((key) => draft[key].length === 0 && view.draft[key].length > 0);

export function draftToOverrides(
  previous: FilterOverrides,
  view: FilterView,
  draft: FilterDraft,
  vault: VaultHint | null = null,
): FilterOverrides {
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
    else if (mustSayAny(key, view, vault)) next[key] = [ANY];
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
