import React from 'react';
import { View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { useTheme } from '../ThemeContext';

export type CardTone = 'default' | 'trust' | 'vault';
export type CardPadding = 'md' | 'lg';

interface Props extends ViewProps {
  tone?: CardTone;
  padding?: CardPadding;
  style?: StyleProp<ViewStyle>;
}

export function Card({ tone = 'default', padding = 'md', style, ...rest }: Props) {
  const { colors, radius, space, elevation } = useTheme();
  const background = tone === 'trust' ? colors.trustSoft : tone === 'vault' ? colors.vault : colors.surface;
  const border = tone === 'trust' ? colors.trust : tone === 'vault' ? colors.vaultSurface : colors.border;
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
