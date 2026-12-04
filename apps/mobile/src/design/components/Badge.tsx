import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../ThemeContext';
import { Icon } from './Icon';
import { Text } from './Text';
import type { ColorRole } from '../tokens/colors';

export type BadgeVariant = 'verified' | 'intention' | 'neutral';

interface Props {
  label: string;
  variant?: BadgeVariant;
}

export function Badge({ label, variant = 'neutral' }: Readonly<Props>) {
  const { colors, radius, space } = useTheme();
  const bg = variant === 'verified' ? colors.trustSoft : variant === 'intention' ? colors.text : colors.surface;
  const fg: ColorRole = variant === 'verified' ? 'onTrustSoft' : variant === 'intention' ? 'bg' : 'text';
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
