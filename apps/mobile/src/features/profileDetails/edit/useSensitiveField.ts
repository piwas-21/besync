import { useCallback, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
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
 * A failure may still have reached the server (e.g. a timeout after commit), so the stored state
 * is re-read from GET /profiles/me and compared with the request: when the server already holds
 * what was asked, it counts as done; when it does not, the flow returns to its step with an error
 * that is now confirmed true; when the state cannot be read, the sheet closes and the card says so. */
/** What the server holds for the field now, or null when it cannot be read. */
async function readStored(field: SensitiveField): Promise<StoredSensitive | null> {
  try {
    const profile = await profileApi.getMyProfile();
    return field === 'religion'
      ? { value: profile.religion ?? null, visible: profile.religionVisible === true }
      : { value: profile.politics ?? null, visible: profile.politicsVisible === true };
  } catch {
    return null;
  }
}

/** Did the server end up holding exactly what the request asked for? */
const requestApplied = (request: SensitiveRequest, server: StoredSensitive): boolean =>
  request.kind === 'put'
    ? server.value === request.value && server.visible === request.visible
    : server.value === null;

export function useSensitiveField(field: SensitiveField, initial: StoredSensitive) {
  const [stored, setStored] = useState<StoredSensitive>(initial);
  const [sheetState, setSheetState] = useState<SensitiveState>(closedState(field));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The last request failed and the re-read failed too: what is stored is not known here. */
  const [unknown, setUnknown] = useState(false);
  const stateRef = useRef(sheetState);
  const busyRef = useRef(false);

  const apply = useCallback((next: SensitiveState) => {
    stateRef.current = next;
    setSheetState(next);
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
        setUnknown(false);
      } catch {
        const server = await readStored(request.field);
        if (!server) {
          apply(closedState(request.field));
          setUnknown(true);
          // The sheet closes without a result: say so, or a screen reader user assumes it saved.
          AccessibilityInfo.announceForAccessibility(t('detailsEdit.sensitive.stateUnknown'));
        } else if (requestApplied(request, server)) {
          setStored(server);
          setUnknown(false);
        } else {
          setStored(server);
          setUnknown(false);
          apply(before);
          setError(request.kind === 'put' ? t('detailsEdit.sensitive.saveFailed') : t('detailsEdit.sensitive.removeFailed'));
        }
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

  return { stored, unknown, state: sheetState, busy, error, dispatch };
}
