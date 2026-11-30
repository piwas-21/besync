import { useCallback, useRef, useState } from 'react';
import { t } from '../../../i18n';
import { serverMessage } from './useProfileFields';

interface Options {
  /** The saved value; the draft starts here and "changed" is measured against it. */
  initial: string;
  /** A message for an invalid draft, or null. */
  validate?: (value: string) => string | null;
  /** Sends the draft; rejects when the server did not accept it. */
  save: (value: string) => Promise<void>;
  /** Runs once the save succeeded (close the editor, show the toast). */
  onSaved: () => void;
}

/**
 * The draft of one text field: validate, save, and on failure keep the text with an inline message
 * so the person can press "Try again". Nothing is saved until they ask.
 */
export function useFieldDraft({ initial, validate, save, onSaved }: Options) {
  const [value, setValueState] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);

  const setValue = useCallback((next: string) => {
    setValueState(next);
    setError(null);
  }, []);

  const dirty = value !== initial;

  /** Back to a clean draft (the editor was opened again). */
  const reset = useCallback((next: string) => {
    setValueState(next);
    setError(null);
    setFailed(false);
  }, []);

  const submit = useCallback(async () => {
    if (inFlight.current) return;
    const message = validate?.(value) ?? null;
    if (message) {
      setError(message);
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      await save(value);
      setFailed(false);
      onSaved();
    } catch (err) {
      setFailed(true);
      setError(serverMessage(err) ?? t('editProfile.saveFailed'));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }, [onSaved, save, validate, value]);

  return { value, setValue, error, failed, saving, dirty, submit, reset };
}
