import React from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, minTouchTarget, useTheme, type IconName } from '../../design';

interface Props {
  icon: IconName;
  label: string;
  hint: string;
  onPress: () => void;
}

/** One entry on the profile menu: icon, label, a one-line hint and a chevron. */
export function ProfileEntryRow({ icon, label, hint, onPress }: Props) {
  const { colors, radius, space } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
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
        <Icon name={icon} size={22} color="primary" />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="body">{label}</Text>
        <Text variant="caption" color="textSecondary" style={{ marginTop: space.xxs }}>
          {hint}
        </Text>
      </View>
      <Icon name="chevron-right" size={20} color="textMuted" />
    </PressableScale>
  );
}
