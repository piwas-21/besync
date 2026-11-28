/**
 * When the Vault unlock moment plays (T-069 decision 4). The backend has no mutual or per-match
 * Vault state (the Vault is one private list per account, GET/PUT/DELETE /v1/vault), so the
 * fallback applies: the moment plays on the first open of the Vault, once per account on this
 * device. It is marked as seen when it starts, so it never replays, not even after a crash.
 */

import { useCallback, useEffect, useState } from 'react';
import { storage } from '../../utils/storage';

/** SecureStore keys allow letters, digits, ".", "-" and "_". */
export const unlockSeenKey = (userId: string): string =>
  `besync.vault.unlockSeen.${userId.replace(/[^A-Za-z0-9._-]/g, '_')}`;

export function useVaultUnlock(userId: string | undefined) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    const key = unlockSeenKey(userId);
    storage
      .getItem(key)
      .then(async (seen) => {
        if (seen || !active) return;
        await storage.setItem(key, new Date().toISOString());
        if (active) setShow(true);
      })
      // Storage unavailable: skip the moment rather than risk playing it on every open.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [userId]);

  const dismiss = useCallback(() => setShow(false), []);
  return { show, dismiss };
}
