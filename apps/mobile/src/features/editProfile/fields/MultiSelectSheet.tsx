import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Sheet, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';
import { toggleWithLimit } from '../../profileDetails/edit/detailsForm';
import { serverMessage } from './useProfileFields';
import { useDiscardGuard } from './useDiscardGuard';

export interface MultiSelectState {
  selected: readonly string[];
  max: number;
  toggle: (key: string) => void;
}

interface Props {
  visible: boolean;
  title: string;
  /** One line under the title ("Pick up to 5 things you love."). */
  hint: string;
  /** The saved list. */
  initial: readonly string[];
  max: number;
  /** Sends the list; rejects when the server refused it. */
  onSave: (selected: string[]) => Promise<void>;
  /** The words for a failed save (default: the server's message). */
  readError?: (error: unknown) => string | null;
  /** The save went through: the caller closes the sheet and shows the toast. */
  onSaved: () => void;
  onClose: () => void;
  /** Below the picker, above Save (the "Show on profile" switch). */
  footer?: React.ReactNode;
  /** The picker (it shows the "n of max" counter and disables extra choices at the limit). */
  children: (state: MultiSelectState) => React.ReactNode;
}

const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((item) => b.includes(item));

/**
 * A multi-select in a sheet: the existing picker, a Save button that stays off until the choice
 * differs from what is saved, and the limit enforced on every toggle. A failed save keeps the choice.
 */
export function MultiSelectSheet({ visible, title, hint, initial, max, onSave, readError = serverMessage, onSaved, onClose, footer, children }: Readonly<Props>) {
  const { space } = useTheme();
  const [selected, setSelected] = useState<readonly string[]>(initial);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const dirty = !sameSet(selected, initial);
  const { requestClose } = useDiscardGuard(dirty, onClose);

  useEffect(() => {
    if (visible) {
      setSelected(initial);
      setFailed(false);
      setError(null);
    }
    // Only a fresh opening resets the choice; a changed `initial` while open must not wipe it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const toggle = useCallback(
    (key: string) => {
      setError(null);
      setSelected((current) => toggleWithLimit(current, key, max));
    },
    [max],
  );

  const submit = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave([...selected]);
      setFailed(false);
      onSaved();
    } catch (err) {
      setFailed(true);
      setError(readError(err) ?? t('editProfile.saveFailed'));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }, [onSave, onSaved, readError, selected]);

  return (
    <Sheet visible={visible} onClose={requestClose} title={title} closeLabel={t('common.close')}>
      <Text variant="callout" color="textSecondary" style={{ marginBottom: space.md }}>
        {hint}
      </Text>
      {children({ selected, max, toggle })}
      {footer}
      <View style={{ marginTop: space.lg, gap: space.sm }}>
        {error ? (
          <Text variant="body" color="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
        <Button
          label={failed ? t('editProfile.tryAgain') : t('editProfile.saveField')}
          loading={saving}
          disabled={!dirty}
          onPress={() => void submit()}
        />
      </View>
    </Sheet>
  );
}
