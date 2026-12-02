import { useEffect, useRef } from 'react';
import { clearPendingSync } from './pendingSync';
import { clearFilterOverrides } from './storage';

/**
 * Drops the previous user's device copy (and its pending-sync mark) when the signed-in user goes
 * away or changes (logout, a 401 that ends the session, account deletion): the same trigger as the
 * other per-user state. Imports only the device storage, so the auth context stays light.
 */
export function useClearFiltersOnSignOut(userId: string | undefined): void {
  const previous = useRef<string | undefined>(undefined);
  useEffect(() => {
    const before = previous.current;
    previous.current = userId;
    if (before && before !== userId) {
      void clearFilterOverrides(before);
      void clearPendingSync(before);
    }
  }, [userId]);
}
