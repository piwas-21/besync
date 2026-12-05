/**
 * One pass to buy: the store's title, description and price (never a price of our own), and the
 * plain promise that it is a one-time purchase. No badge, no countdown, never preselected.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { PressableScale, Text, useTheme } from '../../design';
import { t } from '../../i18n';

interface Props {
  title: string;
  description?: string;
  priceString: string;
  disabled: boolean;
  onPress: () => void;
}

export function PassOption({ title, description, priceString, disabled, onPress }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={t('premium.option.a11y', { title, price: priceString })}
      accessibilityState={{ disabled, selected: false }}
      disabled={disabled}
      onPress={onPress}
      testID="pass-option"
      style={({ pressed }) => [
        styles.card,
        {
          borderRadius: radius.lg,
          padding: space.lg,
          marginBottom: space.sm,
          borderColor: colors.border,
          backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
          opacity: disabled ? 0.6 : 1,
        },
      ]}
    >
      <View style={[styles.text, { paddingRight: space.md }]}>
        <Text variant="headline">{title}</Text>
        {description ? (
          <Text variant="callout" color="textSecondary" style={{ marginTop: space.xxs }}>
            {description}
          </Text>
        ) : null}
        <Text variant="caption" color="textSecondary" style={{ marginTop: space.xs }}>
          {t('premium.option.oneTime')}
        </Text>
      </View>
      <Text variant="title2">{priceString}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1.5 },
  text: { flex: 1 },
});
