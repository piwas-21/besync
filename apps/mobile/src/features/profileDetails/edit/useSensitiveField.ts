import { useCallback, useRef, useState } from 'react';
import { profileApi } from '../../../api/profile';
import { t } from '../../../i18n';
import type { SensitiveField } from '../types';
import {
  closedState,
  reduceSensitive,
  type SensitiveAction,
  type SensitiveRequest,
  type SensitiveState,
} from './sensitiveConsent';

export interface StoredSensitive {
  value: string | null;
  visible: boolean;
}

/**
 * Runs the pure consent flow for one field. The API is called only for the request the reducer
 * returns, i.e. after the explicit "I agree, save" (PUT) or the confirmed removal (DELETE).
 * On a failure the flow returns to the step it came from, with the error, and nothing is stored locally.
 */
export function useSensitiveField(field: SensitiveField, initial: StoredSensitive) {
  const [stored, setStored] = useState<StoredSensitive>(initial);
  const [state, setStateValue] = useState<SensitiveState>(closedState(field));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stateRef = useRef(state);
  const busyRef = useRef(false);

  const apply = useCallback((next: SensitiveState) => {
    stateRef.current = next;
    setStateValue(next);
  }, []);

  const run = useCallback(
    async (request: SensitiveRequest, before: SensitiveState) => {
      busyRef.current = true;
      setBusy(true);
      setError(null);
      try {
        if (request.kind === 'put') {
          const saved = await profileApi.putSensitive(request.field, request.value, request.visible);
          setStored({ value: saved.value, visible: saved.visible });
        } else {
          await profileApi.deleteSensitive(request.field);
          setStored({ value: null, visible: false });
        }
      } catch {
        apply(before);
        setError(request.kind === 'put' ? t('detailsEdit.sensitive.saveFailed') : t('detailsEdit.sensitive.removeFailed'));
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [apply],
  );

  const dispatch = useCallback(
    (action: SensitiveAction) => {
      if (busyRef.current) return;
      const before = stateRef.current;
      const { state: next, request } = reduceSensitive(before, action);
      apply(next);
      setError(null);
      if (request) void run(request, before);
    },
    [apply, run],
  );

  return { stored, state, busy, error, dispatch };
}
