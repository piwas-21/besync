import React from 'react';
import { Button } from '../../design';
import { t } from '../../i18n';

interface Props {
  /** Required at the call site (the static a11y scan reads it there). */
  accessibilityLabel: string;
  onPress: () => void;
  /** An undo is in flight: a second tap does nothing. */
  busy?: boolean;
}

/** Free, one step: takes the last "Not for me" back. Never an upsell. */
export function UndoPassButton({ onPress, busy = false, accessibilityLabel }: Props) {
  return (
    <Button
      testID="undo-pass"
      label={t('discover.undo.label')}
      accessibilityLabel={accessibilityLabel}
      variant="quiet"
      size="sm"
      icon="rotate-ccw"
      loading={busy}
      onPress={onPress}
    />
  );
}
