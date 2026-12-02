/**
 * Discover opens Onboarding by itself when the signed-in person has no profile yet, but only once per
 * person per app run: this memory lives outside the screen, so a remounted DiscoverScreen does not
 * bounce the person back in. The visible "Create profile" button is always the way back in.
 */

const opened = new Set<string>();

/** True the first time it is asked for this person (and remembers it); false after that. */
export function claimOnboardingAutoOpen(userId: string): boolean {
  if (opened.has(userId)) return false;
  opened.add(userId);
  return true;
}

/** Forgets every person. Tests only. */
export function resetOnboardingAutoOpen(): void {
  opened.clear();
}
