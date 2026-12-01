/**
 * Per-field visibility (T-219): `hiddenFields` on the owner's profile lists the detail keys other
 * people never see. Pure helpers; the server applies the same list to the public profile.
 */

/** The hidden keys of a profile; an older server sends none, so nothing is hidden. */
export function hiddenKeys(profile: { hiddenFields?: readonly string[] | null }): readonly string[] {
  return profile.hiddenFields ?? [];
}

export function isFieldHidden(profile: { hiddenFields?: readonly string[] | null }, field: string): boolean {
  return hiddenKeys(profile).includes(field);
}

/** The new hidden list with `field` shown or hidden. The input is never changed; order and other keys stay. */
export function withFieldVisibility(
  profile: { hiddenFields?: readonly string[] | null },
  field: string,
  visible: boolean,
): string[] {
  const rest = hiddenKeys(profile).filter((key) => key !== field);
  return visible ? rest : [...rest, field];
}

/**
 * A copy of `details` without the hidden keys. The favorite interest goes with its interests, as
 * on the server. Used where the owner's own facts are compared with other people's ("Why you two"),
 * so a hidden fact never shows up in a comparison.
 */
export function omitHiddenDetails<T extends Record<string, unknown>>(
  details: T,
  hidden: readonly string[],
): Partial<T> {
  if (hidden.length === 0) return { ...details };
  const copy: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(details)) {
    if (hidden.includes(key)) continue;
    if (key === 'favoriteInterest' && hidden.includes('interests')) continue;
    copy[key] = value;
  }
  return copy as Partial<T>;
}
