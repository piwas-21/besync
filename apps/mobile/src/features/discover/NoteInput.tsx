import React from 'react';
import { TextInput, type StyleProp, type TextStyle } from 'react-native';
import { resolveFontFamily, useTheme } from '../../design';

interface Props {
  value: string;
  onChangeText: (text: string) => void;
  onBlur?: () => void;
  accessibilityLabel: string;
  placeholder?: string;
  autoFocus?: boolean;
  editable?: boolean;
  /** Visible lines of text before the field scrolls. */
  lines?: number;
  testID?: string;
  style?: StyleProp<TextStyle>;
}

/** A multi-line text field on the design tokens (used by the like sheet and the Sync Signal sheet). */
export function NoteInput({
  value,
  onChangeText,
  onBlur,
  accessibilityLabel,
  placeholder,
  autoFocus = false,
  editable = true,
  lines = 3,
  testID,
  style,
}: Readonly<Props>) {
  const { colors, radius, space, type, fontsReady } = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      onBlur={onBlur}
      accessibilityLabel={accessibilityLabel}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      autoFocus={autoFocus}
      editable={editable}
      multiline
      testID={testID}
      style={[
        {
          minHeight: type.body.lineHeight * lines + space.md * 2,
          padding: space.md,
          borderWidth: 1.5,
          borderColor: colors.border,
          borderRadius: radius.md,
          backgroundColor: colors.surface,
          color: colors.text,
          fontFamily: resolveFontFamily(type.body.family, type.body.fontWeight, fontsReady),
          fontSize: type.body.fontSize,
          lineHeight: type.body.lineHeight,
          textAlignVertical: 'top',
        },
        style,
      ]}
    />
  );
}
