/**
 * Field-by-field changes from the filter sheet's draft to the stored overrides (used by
 * `draftToOverrides`). A change is `null` when the field was not touched, `{ value: undefined }`
 * when its override is dropped, and `{ value }` when it is set.
 */
import { AGE_MAX, AGE_WIRE_MAX, type FilterDraft, type FilterView, type ListKey } from './types';

export type OverrideChange = { readonly value: unknown } | null;
export type Overrides = Readonly<Record<string, unknown>>;

type ScalarKey = 'minAge' | 'maxAge' | 'maxDistanceKm' | 'minHeightCm' | 'maxHeightCm';

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((value) => b.includes(value));

/** A stored upper age of 81 to 99 reads as "80+" yet still caps the deck, so it is cleared on apply. */
const hidesAgeCap = (view: FilterView): boolean => (view.maxAgeRaw ?? 0) > AGE_MAX && view.maxAgeRaw !== AGE_WIRE_MAX;

/** A range bound or distance: "80+" and a bound back at its neutral end drop the override. */
export function scalarChange(key: ScalarKey, neutral: number, view: FilterView, draft: FilterDraft): OverrideChange {
  const hiddenCap = key === 'maxAge' && hidesAgeCap(view);
  if (draft[key] === view.draft[key] && !hiddenCap) return null;
  if (key === 'maxAge' && draft.maxAge >= AGE_MAX) return { value: undefined };
  return { value: draft[key] === neutral ? undefined : draft[key] };
}

/** A list preference: changed when it holds other values; an empty list drops the override. */
export function listChange(key: ListKey, view: FilterView, draft: FilterDraft): OverrideChange {
  if (sameSet(draft[key], view.draft[key])) return null;
  return { value: draft[key].length > 0 ? [...draft[key]] : undefined };
}

/** "Verified only": only `true` is stored. */
export function verifiedChange(view: FilterView, draft: FilterDraft): OverrideChange {
  if (draft.verifiedOnly === view.draft.verifiedOnly) return null;
  return { value: draft.verifiedOnly || undefined };
}

/** Everything but `key` (a new object; the input is left as it was). */
export const without = (overrides: Overrides, key: string): Overrides =>
  Object.fromEntries(Object.entries(overrides).filter(([name]) => name !== key));

/**
 * The overrides after one change: an untouched field stays as it was, a set value keeps the key's
 * place (or is appended when new) and a dropped one is removed.
 */
export function applyChange(overrides: Overrides, key: string, change: OverrideChange): Overrides {
  if (change === null) return overrides;
  return change.value === undefined ? without(overrides, key) : { ...overrides, [key]: change.value };
}
