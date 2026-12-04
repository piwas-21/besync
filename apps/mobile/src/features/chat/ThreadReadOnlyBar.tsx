// design: tokens-only
/** Replaces the composer when the thread cannot be written to (unavailable or closed). */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from '../../design';
import { t } from '../../i18n';

type ReadOnlyBarProps = Readonly<{
  /** Localized reason the thread is unavailable; null when it is only closed. */
  reason: string | null;
  bottomInset: number;
}>;

export function ThreadReadOnlyBar({ reason, bottomInset }: ReadOnlyBarProps) {
  const { colors, space } = useTheme();
  return (
    <View
      style={{
        padding: space.md,
        paddingBottom: space.md + bottomInset,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
        backgroundColor: colors.surface,
      }}
      testID="thread-read-only"
    >
      <Text variant="callout" color="textSecondary" style={styles.centerText}>
        {reason ? t('chat.thread.unavailable', { reason }) : t('chat.thread.closedReadOnly')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centerText: { textAlign: 'center' },
});
