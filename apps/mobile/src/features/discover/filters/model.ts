import type { FeedFiltersView } from '../../../api/discover';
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

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * The filters in effect: the server's answer wins; before the first answer, or on an older server
 * without `filters`, the person's own overrides stand in.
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
  const strictFrom: readonly string[] = overrides.dealbreakers ?? [];
  const dealbreakers = PREF_KEYS.filter((key) => strictFrom.includes(key) && isPrefSet(draft, key)).slice(
    0,
    MAX_DEALBREAKERS,
  );
  return {
    draft: { ...draft, dealbreakers },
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

/**
 * Turns the sheet's draft into the new overrides. Only what the person changed becomes an override:
 * an untouched field keeps what it had. Back at "no filter" the override is dropped (the Vault that
 * used to sit underneath was moved into these filters, T-222, so there is nothing to override).
 * "80+" sends no maxAge and "100+ km" no maxDistanceKm. A stored value of 81 to 99 shows as "80+" yet
 * still caps the deck, so it is cleared the same way even when the slider was not touched.
 */
export function draftToOverrides(
  previous: FilterOverrides,
  view: FilterView,
  draft: FilterDraft,
  keep: readonly PrefKey[] = [],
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
      delete next.maxAge;
      continue;
    }
    if (draft[key] === neutral) delete next[key];
    else next[key] = draft[key];
  }
  for (const key of LIST_KEYS) {
    if (sameSet(draft[key], view.draft[key])) continue;
    if (draft[key].length > 0) next[key] = [...draft[key]];
    else delete next[key];
  }
  if (draft.verifiedOnly !== view.draft.verifiedOnly) {
    if (draft.verifiedOnly) next.verifiedOnly = true;
    else delete next.verifiedOnly;
  }
  const own = PREF_KEYS.filter((key) => draft.dealbreakers.includes(key) && isPrefSet(draft, key));
  // Paused Premium dealbreakers stay saved (they are not in the draft: the server ignored them).
  const paused = PREF_KEYS.filter((key) => keep.includes(key) && (previous.dealbreakers ?? []).includes(key));
  const dealbreakers = [...own, ...paused.filter((key) => !own.includes(key))].slice(0, MAX_DEALBREAKERS);
  // An explicit list is what makes the other preferences soft: sent when it names something or when
  // the person sets a preference of their own. Otherwise dropped.
  delete next.dealbreakers;
  if (dealbreakers.length > 0 || hasOwnPref(next)) next.dealbreakers = dealbreakers;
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
 * unchanged): the server allows three so the pool cannot collapse. `reserved` are paused dealbreakers
 * (saved, not in the draft) that still count towards the three.
 */
export function toggleDealbreaker(draft: FilterDraft, key: PrefKey, reserved = 0): FilterDraft {
  if (draft.dealbreakers.includes(key)) {
    return { ...draft, dealbreakers: draft.dealbreakers.filter((k) => k !== key) };
  }
  if (draft.dealbreakers.length + reserved >= MAX_DEALBREAKERS) return draft;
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
