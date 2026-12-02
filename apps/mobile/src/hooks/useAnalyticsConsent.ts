/**
 * Analytics consent bound to the server (ConsentRecord type "analytics").
 *
 * `granted` is null until the server has answered; `answered` is false when the user never made
 * a choice (the prompt shows only then). Withdrawing takes effect locally at once, before the
 * server round trip; granting is applied only after the server stored it.
 */

import { useCallback, useEffect, useState } from 'react';
import gdprApi from '../api/gdpr';
import { useAuth } from '../contexts/AuthContext';
import { isAnalyticsAvailable, setAnalyticsConsent } from '../services/analytics';

interface ConsentView {
  /** Server answer loaded. */
  loaded: boolean;
  /** The user has answered at least once (granted or declined). */
  answered: boolean;
  granted: boolean;
}

const INITIAL: ConsentView = { loaded: false, answered: false, granted: false };

export function useAnalyticsConsent() {
  const { user } = useAuth();
  const userId = user?.id ? String(user.id) : undefined;
  const available = isAnalyticsAvailable();
  const [view, setView] = useState<ConsentView>(INITIAL);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!available || !userId) return;
    let cancelled = false;
    gdprApi
      .getConsent()
      .then((state) => {
        if (cancelled) return;
        const status = state.analytics;
        setView({ loaded: true, answered: status !== null, granted: status?.granted === true });
      })
      .catch(() => {
        // Unknown: stay un-loaded so neither the prompt nor a wrong toggle state is shown.
        if (!cancelled) setView(INITIAL);
      });
    return () => {
      cancelled = true;
    };
  }, [available, userId]);

  /** Returns false when the server could not store the answer. */
  const setGranted = useCallback(
    async (granted: boolean): Promise<boolean> => {
      if (!available || !userId) return false;
      setSaving(true);
      try {
        if (!granted) await setAnalyticsConsent(false);
        await gdprApi.recordAnalyticsConsent(granted);
        if (granted) await setAnalyticsConsent(true, userId);
        setView({ loaded: true, answered: true, granted });
        return true;
      } catch {
        if (!granted) setView({ loaded: true, answered: view.answered, granted: false });
        return false;
      } finally {
        setSaving(false);
      }
    },
    [available, userId, view.answered],
  );

  return { available, ...view, saving, setGranted };
}
