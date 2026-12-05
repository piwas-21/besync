import React from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../ThemeContext';
import { minTouchTarget } from '../tokens/layout';
import { PressableScale, type HapticKind } from './PressableScale';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import type { ColorRole } from '../tokens/colors';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger';
export type ButtonSize = 'md' | 'sm';

interface Props {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  /** Use 'commit' for the one action that sends something (like, Sync Signal). */
  haptic?: HapticKind;
  /** Cap label scaling for chrome with a fixed row (nav-bar style); omit for the default. */
  maxFontSizeMultiplier?: number;
}

const MIN_HEIGHT: Record<ButtonSize, number> = { md: 52, sm: minTouchTarget };

function foreground(variant: ButtonVariant, pressed: boolean): ColorRole {
  if (variant === 'primary') return 'onPrimary';
  if (variant === 'danger') return 'onDanger';
  // Quiet pressed sits on primarySoft: its tested text role keeps contrast >= 4.5.
  if (variant === 'quiet') return pressed ? 'onPrimarySoft' : 'primary';
  return 'text';
}

export function Button({ label, onPress, variant = 'primary', size = 'md', icon, loading = false, disabled = false, accessibilityLabel, accessibilityHint, testID, style, haptic, maxFontSizeMultiplier }: Readonly<Props>) {
  const { colors, radius, space } = useTheme();
  const blocked = disabled || loading;
  const restBg: Record<ButtonVariant, string> = {
    primary: colors.primary,
    danger: colors.danger,
    secondary: 'transparent',
    quiet: 'transparent',
  };
  const pressedBg: Record<ButtonVariant, string> = {
    primary: colors.primaryPressed,
    danger: colors.danger,
    secondary: colors.surfaceMuted,
    quiet: colors.primarySoft,
  };
  const opacity = (pressed: boolean): number => {
    if (disabled) return 0.5;
    return variant === 'danger' && pressed ? 0.85 : 1;
  };
  const borderColor = variant === 'secondary' ? colors.text : 'transparent';

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      testID={testID}
      accessibilityState={{ disabled: blocked, busy: loading }}
      disabled={blocked}
      onPress={onPress}
      haptic={haptic}
      hitSlop={size === 'sm' ? space.xxs : 0}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: MIN_HEIGHT[size],
          minWidth: minTouchTarget,
          borderRadius: radius.full,
          paddingHorizontal: space.xl,
          paddingVertical: space.xs,
          backgroundColor: pressed ? pressedBg[variant] : restBg[variant],
          borderColor,
          opacity: opacity(pressed),
        },
        style,
      ]}
    >
      {({ pressed }) => {
        const fg = foreground(variant, pressed);
        return loading ? (
          <ActivityIndicator color={colors[fg]} />
        ) : (
          <View style={styles.row}>
            {icon ? <Icon name={icon} size={20} color={fg} /> : null}
            <Text
              variant="headline"
              color={fg}
              maxFontSizeMultiplier={maxFontSizeMultiplier}
              style={[{ marginLeft: icon ? space.xs : 0 }, variant === 'quiet' && styles.underline]}
            >
              {label}
            </Text>
          </View>
        );
      }}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
});
