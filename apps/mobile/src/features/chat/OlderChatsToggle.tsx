import React from 'react';
import { StyleSheet } from 'react-native';
import { Icon, PressableScale, Text, useTheme } from '../../design';
import { minTouchTarget } from '../../design/tokens/layout';
import { t } from '../../i18n';

interface Props {
  count: number;
  expanded: boolean;
  onToggle: () => void;
}

/** "Older chats (n)": quiet open chats sit behind this row; tap to show or hide them. */
export function OlderChatsToggle({ count, expanded, onToggle }: Readonly<Props>) {
  const { space } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={t('chat.list.older', { count })}
      accessibilityHint={expanded ? t('chat.list.olderHintExpanded') : t('chat.list.olderHintCollapsed')}
      accessibilityState={{ expanded }}
      onPress={onToggle}
      style={[styles.row, { paddingHorizontal: space.lg, marginTop: space.md }]}
      testID="older-chats-toggle"
    >
      <Text variant="label" color="textSecondary" style={styles.title}>
        {t('chat.list.older', { count })}
      </Text>
      <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={20} color="textMuted" />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: minTouchTarget },
  title: { flex: 1 },
});
