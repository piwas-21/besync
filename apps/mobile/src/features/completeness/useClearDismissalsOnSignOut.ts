import { useEffect, useRef } from 'react';
import { clearDismissals, clearLegacyDismissals } from './dismissalStore';

let legacyCleared = false;

/**
 * Drops the previous user's "Not now" map when the signed-in user goes away or changes (logout, a
 * 401 that ends the session, account deletion), and the old device-wide key once per app run (not
 * moved to any account: its owner is unknown). Imports only the device storage.
 */
export function useClearDismissalsOnSignOut(userId: string | undefined): void {
  const previous = useRef<string | undefined>(undefined);
  useEffect(() => {
    const before = previous.current;
    previous.current = userId;
    if (before && before !== userId) void clearDismissals(before);
  }, [userId]);
  useEffect(() => {
    if (legacyCleared) return;
    legacyCleared = true;
    void clearLegacyDismissals();
  }, []);
}

/** Test seam: forget that the legacy key was already removed in this run. */
export function resetLegacyClearedForTests(): void {
  legacyCleared = false;
}
