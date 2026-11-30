import type { FeedFiltersView, FilterSource } from '../../../api/discover';
import type { VaultHint } from './vaultHint';
import {
  AGE_MAX,
  AGE_MIN,
  AGE_WIRE_MAX,
  ANY,
  DISTANCE_MAX,
  FLEXIBLE_KEYS,
  HEIGHT_MAX,
  HEIGHT_MIN,
  LIST_KEYS,
  type FilterDraft,
  type FilterOverrides,
  type FilterView,
  type FlexibleKey,
} from './types';

const withoutAny = (list: readonly string[] | undefined): readonly string[] =>
  list ? list.filter((value) => value !== ANY) : [];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const flexibleKeys = (list: readonly string[] | undefined): readonly FlexibleKey[] =>
  FLEXIBLE_KEYS.filter((key) => list?.includes(key));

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
    // Ages above the slider's top end (a server or older value up to 100) read as "80+".
    minAge: clamp(from.minAge ?? AGE_MIN, AGE_MIN, AGE_MAX),
    maxAge: clamp(from.maxAge ?? AGE_MAX, AGE_MIN, AGE_MAX),
    maxDistanceKm: from.maxDistanceKm ?? DISTANCE_MAX,
    minHeightCm: clamp(from.minHeightCm ?? HEIGHT_MIN, HEIGHT_MIN, HEIGHT_MAX),
    maxHeightCm: clamp(from.maxHeightCm ?? HEIGHT_MAX, HEIGHT_MIN, HEIGHT_MAX),
    intentions: withoutAny(from.intentions),
    languages: withoutAny(from.languages),
    familyPlans: withoutAny(from.familyPlans),
    smoking: withoutAny(from.smoking),
    interests: withoutAny(from.interests),
    education: withoutAny(from.education),
    exercise: withoutAny(from.exercise),
    drinking: withoutAny(from.drinking),
    kids: withoutAny(from.kids),
    lookingFor: withoutAny(from.lookingFor),
    starSign: withoutAny(from.starSign),
    verifiedOnly: from.verifiedOnly === true,
    flexible: [],
  };
  const withFlexible = { ...draft, flexible: flexibleKeys(from.flexible) };
  const sources: Partial<Record<string, FilterSource>> = { ...(server?.sources ?? {}) };
  if (!server) {
    for (const key of Object.keys(overrides)) sources[key] = 'query';
  }
  return {
    draft: { ...withFlexible, flexible: activeFlexible(withFlexible) },
    sources,
    distanceUnavailable: server?.distanceUnavailable === true,
    maxAgeRaw: from.maxAge,
  };
}

export const isAgeSet = (d: FilterDraft): boolean => d.minAge > AGE_MIN || d.maxAge < AGE_MAX;
export const isDistanceSet = (d: FilterDraft): boolean => d.maxDistanceKm < DISTANCE_MAX;
export const isHeightSet = (d: FilterDraft): boolean => d.minHeightCm > HEIGHT_MIN || d.maxHeightCm < HEIGHT_MAX;

/** True when the filter named by `key` narrows the deck in this draft. */
export function isFilterSet(d: FilterDraft, key: FlexibleKey): boolean {
  if (key === 'age') return isAgeSet(d);
  if (key === 'distance') return isDistanceSet(d);
  if (key === 'height') return isHeightSet(d);
  return d[key].length > 0;
}

/** The flexible keys whose filter is still set (a soft filter that is off means nothing). */
const activeFlexible = (d: FilterDraft): readonly FlexibleKey[] => d.flexible.filter((key) => isFilterSet(d, key));

/** How many filters really narrow the deck (a full range or "No limit" does not count). */
export function activeFilterCount(view: FilterView): number {
  const { draft } = view;
  let count = 0;
  if (isAgeSet(draft)) count += 1;
  if (isDistanceSet(draft) && !view.distanceUnavailable) count += 1;
  if (isHeightSet(draft)) count += 1;
  for (const key of LIST_KEYS) if (draft[key].length > 0) count += 1;
  if (draft.verifiedOnly) count += 1;
  return count;
}

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((value) => b.includes(value));

/** True when the Vault contributes this key (age: either bound). */
export const isFromVault = (view: FilterView, key: string): boolean =>
  (key === 'minAge' || key === 'maxAge' ? ageSource(view.sources) : view.sources[key]) === 'vault';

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

/**
 * Turns the sheet's draft into the new overrides. Only what the person changed becomes an override:
 * an untouched field keeps what it had (so a Vault value stays the Vault's). Back at "no filter"
 * the override is dropped, unless the Vault has a value that must be overridden (lists send ANY,
 * ages send the full range). "80+" sends no maxAge and "100+ km" no maxDistanceKm; only an upper age
 * that has to override the Vault says 100 (the person's own earlier override is simply dropped). A
 * source value of 81 to 99 shows as "80+" yet still caps the deck, so it is cleared the same way even
 * when the slider was not touched. Height, verified and the new lists have no Vault source: dropped.
 */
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
    ['minHeightCm', HEIGHT_MIN],
    ['maxHeightCm', HEIGHT_MAX],
  ] as const;
  for (const [key, neutral] of scalars) {
    const hiddenCap = key === 'maxAge' && (view.maxAgeRaw ?? 0) > AGE_MAX && view.maxAgeRaw !== AGE_WIRE_MAX;
    if (draft[key] === view.draft[key] && !hiddenCap) continue;
    if (key === 'maxAge' && draft.maxAge >= AGE_MAX) {
      if (isFromVault(view, 'maxAge')) next.maxAge = AGE_WIRE_MAX;
      else delete next.maxAge;
      continue;
    }
    // Age may sit over a Vault value (the person could have moved it before): neutral is sent, not dropped.
    if (draft[key] === neutral && key !== 'minAge' && key !== 'maxAge') delete next[key];
    else next[key] = draft[key];
  }
  for (const key of LIST_KEYS) {
    if (sameSet(draft[key], view.draft[key])) continue;
    if (draft[key].length > 0) next[key] = [...draft[key]];
    else if (mustSayAny(key, view, vault)) next[key] = [ANY];
    else delete next[key];
  }
  if (draft.verifiedOnly !== view.draft.verifiedOnly) {
    if (draft.verifiedOnly) next.verifiedOnly = true;
    else delete next.verifiedOnly;
  }
  const flexible = activeFlexible(draft);
  if (!sameSet(flexible, view.draft.flexible)) {
    if (flexible.length > 0) next.flexible = [...flexible];
    else delete next.flexible;
  }
  return next as FilterOverrides;
}

export const toggleValue = (list: readonly string[], value: string): readonly string[] =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

/** Adds the key to, or removes it from, the flexible set. */
export function toggleFlexible(list: readonly FlexibleKey[], key: FlexibleKey): readonly FlexibleKey[] {
  return list.includes(key) ? list.filter((item) => item !== key) : [...list, key];
}

/** The range after one bound moved: the other bound is pushed along so min never passes max. */
function moveRange(
  draft: FilterDraft,
  keys: { min: 'minAge' | 'minHeightCm'; max: 'maxAge' | 'maxHeightCm' },
  bound: 'min' | 'max',
  value: number,
  limits: readonly [number, number],
): FilterDraft {
  const clamped = clamp(Math.round(value), limits[0], limits[1]);
  const next = { ...draft };
  if (bound === 'min') {
    next[keys.min] = clamped;
    next[keys.max] = Math.max(draft[keys.max], clamped);
  } else {
    next[keys.max] = clamped;
    next[keys.min] = Math.min(draft[keys.min], clamped);
  }
  return next;
}

export const moveAge = (draft: FilterDraft, bound: 'min' | 'max', value: number): FilterDraft =>
  moveRange(draft, { min: 'minAge', max: 'maxAge' }, bound, value, [AGE_MIN, AGE_MAX]);

export const moveHeight = (draft: FilterDraft, bound: 'min' | 'max', value: number): FilterDraft =>
  moveRange(draft, { min: 'minHeightCm', max: 'maxHeightCm' }, bound, value, [HEIGHT_MIN, HEIGHT_MAX]);

/** Clears one filter back to "no filter" (and makes it strict again). */
export function clearFilter(draft: FilterDraft, key: FlexibleKey): FilterDraft {
  const flexible = draft.flexible.filter((item) => item !== key);
  if (key === 'age') return { ...draft, minAge: AGE_MIN, maxAge: AGE_MAX, flexible };
  if (key === 'distance') return { ...draft, maxDistanceKm: DISTANCE_MAX, flexible };
  if (key === 'height') return { ...draft, minHeightCm: HEIGHT_MIN, maxHeightCm: HEIGHT_MAX, flexible };
  return { ...draft, [key]: [], flexible };
}
