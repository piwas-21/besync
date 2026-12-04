import React from 'react';
import { View } from 'react-native';
import { Icon, Text, useTheme } from '../../design';

interface Props {
  message: string;
}

/** An inline error banner for a form (or a social sign-in step). Stays until the next attempt. */
export function FormError({ message }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space.xs,
        padding: space.sm,
        borderRadius: radius.sm,
        borderWidth: 1,
        borderColor: colors.danger,
        backgroundColor: colors.dangerSoft,
      }}
    >
      <Icon name="warningCircle" size={20} color="danger" />
      <Text variant="callout" color="danger" style={{ flex: 1 }}>
        {message}
      </Text>
    </View>
  );
}
