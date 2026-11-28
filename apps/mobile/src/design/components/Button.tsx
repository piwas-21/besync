import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTheme } from '../ThemeContext';
import { minTouchTarget } from '../tokens/layout';
import { PressableScale } from './PressableScale';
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
}

const MIN_HEIGHT: Record<ButtonSize, number> = { md: 52, sm: minTouchTarget };

export function Button({ label, onPress, variant = 'primary', size = 'md', icon, loading = false, disabled = false, accessibilityLabel }: Props) {
  const { colors, radius, space } = useTheme();
  const blocked = disabled || loading;

  const fg: ColorRole =
    variant === 'primary' ? 'onPrimary' : variant === 'danger' ? 'onDanger' : variant === 'quiet' ? 'primary' : 'text';
  const background =
    variant === 'primary' ? colors.primary : variant === 'danger' ? colors.danger : 'transparent';
  const borderColor = variant === 'secondary' ? colors.text : 'transparent';

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: blocked, busy: loading }}
      disabled={blocked}
      onPress={onPress}
      hitSlop={size === 'sm' ? space.xxs : 0}
      style={[
        styles.base,
        {
          minHeight: MIN_HEIGHT[size],
          minWidth: minTouchTarget,
          borderRadius: radius.full,
          paddingHorizontal: space.xl,
          paddingVertical: space.xs,
          backgroundColor: background,
          borderColor,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors[fg]} />
      ) : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} size={18} color={fg} /> : null}
          <Text
            variant="headline"
            color={fg}
            style={[{ marginLeft: icon ? space.xs : 0 }, variant === 'quiet' && styles.underline]}
          >
            {label}
          </Text>
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
});
