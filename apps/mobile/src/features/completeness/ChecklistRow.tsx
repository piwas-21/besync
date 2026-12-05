import React from 'react';
import { View } from 'react-native';
import type { CompletenessItem } from '../../api/profile';
import { Icon, PressableScale, Text, minTouchTarget, useTheme } from '../../design';
import { t } from '../../i18n';
import { itemHintKey, itemLabelKey } from './model';

interface Props {
  item: CompletenessItem;
  onPress: () => void;
}

/** One checklist row: tick or empty circle, what it is, a short hint, and a chevron. */
export function ChecklistRow({ item, onPress }: Readonly<Props>) {
  const { colors, radius, space } = useTheme();
  const label = t(itemLabelKey(item.key));
  const state = t(item.done ? 'completeness.row.done' : 'completeness.row.todo');
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${state}`}
      accessibilityHint={t(itemHintKey(item.key))}
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: minTouchTarget,
        padding: space.md,
        marginTop: space.xs,
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: radius.md,
      }}
    >
      <View style={{ width: space.xl, alignItems: 'center', marginRight: space.sm }}>
        <Icon name={item.done ? 'checkCircle' : 'circle'} size={24} color={item.done ? 'trust' : 'textMuted'} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="body">{label}</Text>
        <Text variant="caption" color="textSecondary" style={{ marginTop: space.xxs }}>
          {t(itemHintKey(item.key))}
        </Text>
      </View>
      <Icon name="chevronRight" size={20} color="textMuted" />
    </PressableScale>
  );
}
