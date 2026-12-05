import React, { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { resolveFontFamily, Text, useTheme } from '../../design';

interface Props extends Omit<TextInputProps, 'style' | 'placeholderTextColor'> {
  /** Visible label above the field. */
  label: string;
  /** Label read by screen readers (the input itself carries it). */
  accessibilityLabel: string;
  /** Validation message for this field. */
  error?: string;
  /** Extra line under the input (a character counter). */
  footer?: React.ReactNode;
}

/** A labelled text field of the profile form: tokens only, focus and error borders, inline error. */
export function ProfileField({ label, accessibilityLabel, error, footer, multiline, onFocus, onBlur, ...input }: Readonly<Props>) {
  const { colors, type, space, radius, fontsReady } = useTheme();
  const [focused, setFocused] = useState(false);
  let borderColor = focused ? colors.primary : colors.borderStrong;
  if (error) borderColor = colors.danger;

  return (
    <View style={{ gap: space.xxs, marginBottom: space.lg }}>
      <Text variant="label" color="textSecondary" accessibilityElementsHidden importantForAccessibility="no">
        {label}
      </Text>
      <TextInput
        {...input}
        accessibilityLabel={accessibilityLabel}
        multiline={multiline}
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
          minHeight: multiline ? 120 : 52,
          paddingHorizontal: space.md,
          paddingVertical: space.sm,
          borderRadius: radius.md,
          borderWidth: focused || error ? 2 : 1,
          borderColor,
          backgroundColor: colors.surface,
          color: colors.text,
          fontFamily: resolveFontFamily(type.body.family, type.body.fontWeight, fontsReady),
          fontSize: type.body.fontSize,
          textAlignVertical: multiline ? 'top' : 'center',
        }}
      />
      {footer}
      {error ? (
        <Text variant="caption" color="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}
