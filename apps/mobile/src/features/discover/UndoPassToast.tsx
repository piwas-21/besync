import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { Button, Text, minTouchTarget, useTheme } from '../../design';
import { t } from '../../i18n';

/** How long a pass can be taken back from the toast. */
export const UNDO_WINDOW_MS = 5000;

interface Props {
  name: string;
  /** Changes with every pass: a new pass restarts the five seconds. */
  seq: number;
  onUndo: () => void;
  /** The five seconds are over. */
  onExpire: () => void;
  /** An undo is in flight: a second tap does nothing. */
  busy?: boolean;
}

/** Free, one step: "Passed on Mila · Undo" for five seconds after a pass. Never an upsell. */
export function UndoPassToast({ name, seq, onUndo, onExpire, busy = false }: Props) {
  const { space } = useTheme();
  const expire = useRef(onExpire);
  expire.current = onExpire;

  useEffect(() => {
    const timer = setTimeout(() => expire.current(), UNDO_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [seq]);

  return (
    <View
      testID="undo-toast"
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', minHeight: minTouchTarget, marginBottom: space.xs }}
    >
      <Text variant="callout" numberOfLines={1} style={{ flex: 1 }}>
        {t('discover.undo.passed', { name })}
      </Text>
      <Button
        testID="undo-pass"
        label={t('discover.undo.label')}
        accessibilityLabel={t('discover.undo.a11y')}
        variant="quiet"
        size="sm"
        icon="rotate-ccw"
        loading={busy}
        onPress={onUndo}
      />
    </View>
  );
}
