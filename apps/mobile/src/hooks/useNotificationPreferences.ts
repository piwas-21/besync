/**
 * Notification preferences (per-type opt-out), bound to the core-api preferences endpoint.
 * Changes apply immediately and roll back if the server rejects them.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { notificationsApi, NotificationPreferences } from '../api/notifications';

interface UseNotificationPreferencesResult {
  preferences: NotificationPreferences | null;
  isLoading: boolean;
  /** True when the preferences could not be loaded. */
  hasError: boolean;
  /** Resolves false (and restores the old value) when saving failed. */
  setPreference: (key: keyof NotificationPreferences, value: boolean) => Promise<boolean>;
}

export function useNotificationPreferences(): UseNotificationPreferencesResult {
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  // Always the newest value, so rapid toggles roll back only their own key.
  const latest = useRef<NotificationPreferences | null>(null);

  const apply = useCallback((next: NotificationPreferences) => {
    latest.current = next;
    setPreferences(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    notificationsApi
      .getPreferences()
      .then((loaded) => {
        if (!cancelled) apply(loaded);
      })
      .catch(() => {
        if (!cancelled) setHasError(true);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apply]);

  const setPreference = useCallback(
    async (key: keyof NotificationPreferences, value: boolean): Promise<boolean> => {
      const current = latest.current;
      if (!current) return false;
      const previous = current[key];
      apply({ ...current, [key]: value });
      try {
        await notificationsApi.updatePreferences({ [key]: value });
        return true;
      } catch {
        if (latest.current) apply({ ...latest.current, [key]: previous });
        return false;
      }
    },
    [apply],
  );

  return { preferences, isLoading, hasError, setPreference };
}

export default useNotificationPreferences;
