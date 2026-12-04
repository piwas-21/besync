import React from 'react';
import { View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { useTheme } from '../ThemeContext';

export type CardTone = 'default' | 'trust';
export type CardPadding = 'md' | 'lg';

interface Props extends ViewProps {
  tone?: CardTone;
  padding?: CardPadding;
  style?: StyleProp<ViewStyle>;
}

export function Card({ tone = 'default', padding = 'md', style, ...rest }: Readonly<Props>) {
  const { colors, radius, space, elevation } = useTheme();
  const background = tone === 'trust' ? colors.trustSoft : colors.surface;
  const border = tone === 'trust' ? colors.trust : colors.border;
  return (
    <View
      {...rest}
      style={[
        elevation.card,
        {
          backgroundColor: background,
          borderColor: border,
          borderWidth: 1,
          borderRadius: radius.lg,
          padding: padding === 'lg' ? space.xl : space.lg,
        },
        style,
      ]}
    />
  );
}
