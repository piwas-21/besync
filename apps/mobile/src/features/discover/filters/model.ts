import type { FeedFiltersView, FilterSource } from '../../../api/discover';
import type { VaultHint } from './vaultHint';
import {
  AGE_MAX,
  AGE_MIN,
  AGE_WIRE_MAX,
  ANY,
  DISTANCE_MAX,
  HEIGHT_MAX,
  HEIGHT_MIN,
  LIST_KEYS,
  MAX_DEALBREAKERS,
  PREF_KEYS,
  type FilterDraft,
  type FilterOverrides,
  type FilterView,
  type PrefKey,
} from './types';

const withoutAny = (list: readonly string[] | undefined): readonly string[] =>
  list ? list.filter((value) => value !== ANY) : [];

/** Lists the Vault can also fill (see `mustSayAny`). */
const VAULT_LISTS: readonly string[] = ['intentions', 'smoking'];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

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
    education: withoutAny(from.education),
    exercise: withoutAny(from.exercise),
    drinking: withoutAny(from.drinking),
    kids: withoutAny(from.kids),
    interests: withoutAny(from.interests),
    lookingFor: withoutAny(from.lookingFor),
    starSign: withoutAny(from.starSign),
    cannabis: withoutAny(from.cannabis),
    verifiedOnly: from.verifiedOnly === true,
    dealbreakers: [],
    runOut: overrides.runOut === true,
  };
  // The person's own list wins; before they saved one, a Vault value is a dealbreaker (it is strict).
  const vaultStrict = VAULT_LISTS.filter((key) => server?.sources?.[key] === 'vault');
  const strictFrom: readonly string[] = overrides.dealbreakers ?? vaultStrict;
  const dealbreakers = PREF_KEYS.filter((key) => strictFrom.includes(key) && isPrefSet(draft, key)).slice(
    0,
    MAX_DEALBREAKERS,
  );
  const sources: Partial<Record<string, FilterSource>> = { ...(server?.sources ?? {}) };
  if (!server) {
    for (const key of Object.keys(overrides)) sources[key] = 'query';
  }
  return {
    draft: { ...draft, dealbreakers },
    sources,
    distanceUnavailable: server?.distanceUnavailable === true,
    maxAgeRaw: from.maxAge,
  };
}

export const isAgeSet = (d: FilterDraft): boolean => d.minAge > AGE_MIN || d.maxAge < AGE_MAX;
export const isDistanceSet = (d: FilterDraft): boolean => d.maxDistanceKm < DISTANCE_MAX;
export const isHeightSet = (d: FilterDraft): boolean => d.minHeightCm > HEIGHT_MIN || d.maxHeightCm < HEIGHT_MAX;

/** True when the preference named by `key` narrows the deck in this draft. */
export function isPrefSet(d: FilterDraft, key: PrefKey): boolean {
  if (key === 'height') return isHeightSet(d);
  if (key === 'verified') return d.verifiedOnly;
  return d[key].length > 0;
}

/** How many filters really narrow the deck (a full range or "No limit" does not count). */
export function activeFilterCount(view: FilterView): number {
  const { draft } = view;
  let count = 0;
  if (isAgeSet(draft)) count += 1;
  if (isDistanceSet(draft) && !view.distanceUnavailable) count += 1;
  for (const key of PREF_KEYS) if (isPrefSet(draft, key)) count += 1;
  return count;
}

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((value) => b.includes(value));

/** True when the Vault contributes this key (age: either bound). */
export const isFromVault = (view: FilterView, key: string): boolean =>
  (key === 'minAge' || key === 'maxAge' ? ageSource(view.sources) : view.sources[key]) === 'vault';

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
  // Dealbreakers are always sent as an explicit list once the person has saved: that is what makes the
  // other preferences soft. Back at none with nothing saved before, the override is dropped.
  const dealbreakers = PREF_KEYS.filter((key) => draft.dealbreakers.includes(key) && isPrefSet(draft, key));
  // An explicit list is what makes the other preferences soft: sent when it names something, when the
  // person sets a preference of their own, or when it turns a Vault dealbreaker off. Otherwise dropped.
  const vaultLost = view.draft.dealbreakers.some((key) => isFromVault(view, key) && !dealbreakers.includes(key));
  delete next.dealbreakers;
  const onlyVault = dealbreakers.every((key) => isFromVault(view, key) && view.draft.dealbreakers.includes(key));
  if (!onlyVault || hasOwnPref(next) || vaultLost) {
    next.dealbreakers = dealbreakers;
  }
  if (draft.runOut) next.runOut = true;
  else delete next.runOut;
  return next as FilterOverrides;
}

/** True when the overrides set a preference of the person's own (not `ANY`, which only switches one off). */
function hasOwnPref(next: Record<string, unknown>): boolean {
  if (next.minHeightCm !== undefined || next.maxHeightCm !== undefined || next.verifiedOnly === true) return true;
  return LIST_KEYS.some((key) => {
    const list = next[key];
    return Array.isArray(list) && list.length > 0 && !list.includes(ANY);
  });
}

export const toggleValue = (list: readonly string[], value: string): readonly string[] =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

/**
 * Turns the dealbreaker for a preference on or off. A fourth one is refused (the draft comes back
 * unchanged): the server allows three so the pool cannot collapse.
 */
export function toggleDealbreaker(draft: FilterDraft, key: PrefKey): FilterDraft {
  if (draft.dealbreakers.includes(key)) {
    return { ...draft, dealbreakers: draft.dealbreakers.filter((k) => k !== key) };
  }
  if (draft.dealbreakers.length >= MAX_DEALBREAKERS) return draft;
  return { ...draft, dealbreakers: [...draft.dealbreakers, key] };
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

/** Clears one preference back to "Open to all" (and drops its dealbreaker). */
export function clearPref(draft: FilterDraft, key: PrefKey): FilterDraft {
  const dealbreakers = draft.dealbreakers.filter((item) => item !== key);
  if (key === 'height') return { ...draft, minHeightCm: HEIGHT_MIN, maxHeightCm: HEIGHT_MAX, dealbreakers };
  if (key === 'verified') return { ...draft, verifiedOnly: false, dealbreakers };
  return { ...draft, [key]: [], dealbreakers };
}
