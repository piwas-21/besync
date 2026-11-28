import React from 'react';
import { Text as RNText, type TextProps } from 'react-native';
import { useTheme } from '../ThemeContext';
import type { ColorRole } from '../tokens/colors';
import { displayRoles, fontFamilies, type TypeRoleName } from '../tokens/typography';

export interface DesignTextProps extends TextProps {
  variant?: TypeRoleName;
  color?: ColorRole;
}

export function Text({ variant = 'body', color = 'text', style, allowFontScaling = true, maxFontSizeMultiplier, ...rest }: DesignTextProps) {
  const { type, colors } = useTheme();
  const role = type[variant];
  const isDisplay = displayRoles.includes(variant);
  return (
    <RNText
      {...rest}
      allowFontScaling={allowFontScaling}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? (isDisplay ? 1.6 : 2)}
      style={[
        {
          fontFamily: fontFamilies[role.family],
          fontSize: role.fontSize,
          lineHeight: role.lineHeight,
          fontWeight: role.fontWeight,
          letterSpacing: role.letterSpacing,
          color: colors[color],
        },
        style,
      ]}
    />
  );
}
