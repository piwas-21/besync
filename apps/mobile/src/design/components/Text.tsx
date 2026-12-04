import React from 'react';
import { StyleSheet, Text as RNText, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '../ThemeContext';
import type { ColorRole } from '../tokens/colors';
import { displayRoles, type TypeRoleName } from '../tokens/typography';
import { resolveFontFamily } from '../fonts';

export interface DesignTextProps extends TextProps {
  variant?: TypeRoleName;
  color?: ColorRole;
}

export function Text({ variant = 'body', color = 'text', style, allowFontScaling = true, maxFontSizeMultiplier, ...rest }: Readonly<DesignTextProps>) {
  const { type, colors, fontsReady } = useTheme();
  const role = type[variant];
  const isDisplay = displayRoles.includes(variant);
  const fontFamily = resolveFontFamily(role.family, role.fontWeight, fontsReady);
  // A loaded face carries its own weight: a caller's fontWeight would add a synthetic bold (iOS)
  // or pick a mismatched face (Android), so it is dropped. Use a different variant instead.
  const callerStyle = fontFamily ? omitFontWeight(StyleSheet.flatten(style)) : style;
  return (
    <RNText
      {...rest}
      allowFontScaling={allowFontScaling}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? (isDisplay ? 1.6 : 2)}
      style={[
        {
          fontFamily,
          fontSize: role.fontSize,
          lineHeight: role.lineHeight,
          // A loaded face already carries its weight; a synthetic weight on top would double it.
          fontWeight: fontFamily ? undefined : role.fontWeight,
          letterSpacing: role.letterSpacing,
          color: colors[color],
        },
        callerStyle,
      ]}
    />
  );
}

function omitFontWeight(flat: TextStyle | null | undefined): TextStyle | null | undefined {
  if (!flat || flat.fontWeight === undefined) return flat;
  const { fontWeight: _dropped, ...restStyle } = flat;
  return restStyle;
}
