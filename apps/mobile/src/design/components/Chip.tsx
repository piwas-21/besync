import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../ThemeContext';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

/** Visible height; a 6 pt hit slop on top and bottom makes the 44 pt touch target. */
export const CHIP_MIN_HEIGHT = 32;
const HIT_SLOP = { top: 6, bottom: 6, left: 0, right: 0 } as const;

interface Props {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
  /** A decorative icon before the label (regular weight unselected, fill selected once T-215 lands). */
  icon?: IconName;
  /** A decorative emoji before the label (the label alone names the chip). */
  emoji?: string | null;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * A choice chip. Unselected: surface with a 3:1 outline. Selected: terracotta fill, white text and a
 * leading check, so colour is never the only signal (WCAG 1.4.1). Selection haptic on press.
 */
export function Chip({ label, selected = false, disabled = false, onPress, icon, emoji, accessibilityHint, testID, style }: Readonly<Props>) {
  const { colors, radius, space } = useTheme();
  const foreground = selected ? 'onPrimary' : 'text';
  const selectedFill = (pressed: boolean) => (pressed ? colors.primaryPressed : colors.primary);
  const restFill = (pressed: boolean) => (pressed ? colors.surfaceMuted : colors.surface);
  const outline = disabled ? colors.border : colors.controlOff;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      testID={testID}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      haptic="selection"
      hitSlop={HIT_SLOP}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: CHIP_MIN_HEIGHT,
          borderRadius: radius.full,
          paddingHorizontal: space.sm,
          gap: space.xxs,
          backgroundColor: selected ? selectedFill(pressed) : restFill(pressed),
          borderColor: selected ? selectedFill(pressed) : outline,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}
    >
      {selected ? <Icon name="check" size={16} color={foreground} /> : null}
      {icon ? <Icon name={icon} size={16} color={foreground} /> : null}
      {emoji ? (
        <Text variant="callout" accessibilityElementsHidden importantForAccessibility="no">
          {emoji}
        </Text>
      ) : null}
      <Text variant="callout" color={foreground}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
});
