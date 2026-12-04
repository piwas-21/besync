import React, { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { resolveFontFamily, Text, useTheme } from '../../design';

interface Props extends Omit<TextInputProps, 'style' | 'placeholderTextColor'> {
  /** Shown above the field and used as its accessibility label. */
  label: string;
  /** A validation message for this field; shown unchanged under the input. */
  error?: string;
}

/** A labelled text field for the auth forms: tokens only, focus and error borders, inline error text. */
export function TextField({ label, error, onFocus, onBlur, ...input }: Readonly<Props>) {
  const { colors, type, space, radius, fontsReady } = useTheme();
  const [focused, setFocused] = useState(false);
  let borderColor = focused ? colors.primary : colors.borderStrong;
  if (error) borderColor = colors.danger;

  return (
    <View style={{ gap: space.xxs }}>
      {/* The input carries the label for screen readers; the visible label would be read twice. */}
      <Text variant="label" color="textSecondary" accessibilityElementsHidden importantForAccessibility="no">
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        {...input}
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
          minHeight: 52,
          paddingHorizontal: space.md,
          paddingVertical: space.sm,
          borderRadius: radius.md,
          borderWidth: focused || error ? 2 : 1,
          borderColor,
          backgroundColor: colors.surface,
          color: colors.text,
          fontFamily: resolveFontFamily(type.body.family, type.body.fontWeight, fontsReady),
          fontSize: type.body.fontSize,
        }}
      />
      {error ? (
        <Text variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
