import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { Button, Text, useTheme } from '../../design';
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

/**
 * Free, one step: a small floating pill, "Passed on Mila · Undo", for five seconds after a pass.
 * Never an upsell. The caller centres it above the action buttons.
 */
export function UndoPassToast({ name, seq, onUndo, onExpire, busy = false }: Readonly<Props>) {
  const { colors, radius, space, elevation } = useTheme();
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
      style={[
        elevation.float,
        {
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'center',
          maxWidth: '100%',
          paddingLeft: space.md,
          paddingRight: space.xxs,
          borderRadius: radius.full,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
        },
      ]}
    >
      <Text variant="callout" numberOfLines={1} style={{ flexShrink: 1 }}>
        {t('discover.undo.passed', { name })}
      </Text>
      <Button
        testID="undo-pass"
        label={t('discover.undo.label')}
        accessibilityLabel={t('discover.undo.a11y')}
        variant="quiet"
        size="sm"
        icon="undo"
        loading={busy}
        onPress={onUndo}
      />
    </View>
  );
}
