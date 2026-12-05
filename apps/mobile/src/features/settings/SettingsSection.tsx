import React from 'react';
import { View } from 'react-native';
import { Text, screenGutter, useTheme } from '../../design';

interface Props {
  title: string;
  children: React.ReactNode;
}

/** A titled group of rows on a surface, the unit Settings is built from. */
export function SettingsSection({ title, children }: Readonly<Props>) {
  const { colors, radius, space } = useTheme();
  return (
    <View style={{ marginBottom: space.lg, marginHorizontal: screenGutter }}>
      <Text
        variant="label"
        color="textSecondary"
        accessibilityRole="header"
        style={{ paddingHorizontal: space.xxs, paddingBottom: space.xs }}
      >
        {title}
      </Text>
      <View
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radius.lg,
          overflow: 'hidden',
        }}
      >
        {children}
      </View>
    </View>
  );
}
