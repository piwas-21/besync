import React from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Icon, Text, useTheme } from '../../../design';
import { t } from '../../../i18n';

/** From this text scale the label sits above the value instead of beside it. */
export const STACK_FONT_SCALE = 1.3;

interface Props {
  label: string;
  /** What is saved, or null/empty for a muted "Add". */
  value: string | null;
  onPress: () => void;
  testID?: string;
}

/** One field of a settings group: label left, value right (truncated), chevron; at least 44pt tall. */
export function FieldRow({ label, value, onPress, testID }: Props) {
  const { colors, space } = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > STACK_FONT_SCALE;
  const empty = !value;
  const shown = empty ? t('editProfile.add') : value;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={empty ? `${label}, ${t('editProfile.add')}` : `${label}, ${value}`}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 52,
        flexDirection: stacked ? 'column' : 'row',
        alignItems: stacked ? 'stretch' : 'center',
        justifyContent: 'space-between',
        gap: stacked ? space.xxs : space.sm,
        paddingVertical: space.xs,
        paddingHorizontal: space.md,
        backgroundColor: pressed ? colors.primarySoft : 'transparent',
      })}
    >
      <Text variant="body" style={stacked ? undefined : { flexShrink: 0, maxWidth: '45%' }}>
        {label}
      </Text>
      <View style={{ flex: stacked ? undefined : 1, flexDirection: 'row', alignItems: 'center', gap: space.xxs }}>
        <Text
          variant="body"
          color={empty ? 'textMuted' : 'textSecondary'}
          numberOfLines={stacked ? 3 : 1}
          style={{ flex: 1, textAlign: stacked ? 'left' : 'right' }}
        >
          {shown}
        </Text>
        <Icon name="chevron-right" size={18} color="textMuted" />
      </View>
    </Pressable>
  );
}
