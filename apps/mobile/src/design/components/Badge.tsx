import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../ThemeContext';
import { Icon } from './Icon';
import { Text } from './Text';
import type { ColorRole, ColorRoles } from '../tokens/colors';

export type BadgeVariant = 'verified' | 'intention' | 'neutral';

interface Props {
  label: string;
  variant?: BadgeVariant;
}

function badgeColors(variant: BadgeVariant, colors: ColorRoles): { bg: string; fg: ColorRole } {
  if (variant === 'verified') return { bg: colors.trustSoft, fg: 'onTrustSoft' };
  if (variant === 'intention') return { bg: colors.text, fg: 'bg' };
  return { bg: colors.surface, fg: 'text' };
}

export function Badge({ label, variant = 'neutral' }: Readonly<Props>) {
  const { colors, radius, space } = useTheme();
  const { bg, fg } = badgeColors(variant, colors);
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[
        styles.base,
        {
          backgroundColor: bg,
          borderColor: variant === 'neutral' ? colors.border : bg,
          borderRadius: radius.full,
          paddingHorizontal: space.sm,
          paddingVertical: space.xxs,
        },
      ]}
    >
      {variant === 'verified' ? <Icon name="verified" size={16} color={fg} weight="fill" /> : null}
      <Text variant="label" color={fg} style={variant === 'verified' ? { marginLeft: space.xxs } : undefined}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderWidth: 1 },
});
