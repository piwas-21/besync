import React, { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { resolveFontFamily, Text, useTheme } from '../../design';

interface Props extends Omit<TextInputProps, 'style' | 'placeholderTextColor' | 'multiline'> {
  /** Shown above the field. */
  label: string;
  /** Read by screen readers instead of the visible label (which may say "(optional)"). */
  accessibilityLabel: string;
}

/** A multi-line text box (about three lines tall) on the design tokens, with a focus border. */
export function MultilineField({ label, accessibilityLabel, onFocus, onBlur, ...input }: Readonly<Props>) {
  const { colors, type, space, radius, fontsReady } = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={{ gap: space.xxs }}>
      <Text variant="label" color="textSecondary" accessibilityElementsHidden importantForAccessibility="no">
        {label}
      </Text>
      <TextInput
        accessibilityLabel={accessibilityLabel}
        {...input}
        multiline
        numberOfLines={3}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primary}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={{
          minHeight: 96,
          padding: space.md,
          borderRadius: radius.md,
          borderWidth: focused ? 2 : 1,
          borderColor: focused ? colors.primary : colors.borderStrong,
          backgroundColor: colors.surface,
          color: colors.text,
          fontFamily: resolveFontFamily(type.body.family, type.body.fontWeight, fontsReady),
          fontSize: type.body.fontSize,
          textAlignVertical: 'top',
        }}
      />
    </View>
  );
}
