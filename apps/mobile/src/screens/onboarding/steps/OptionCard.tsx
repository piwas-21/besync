// design: tokens-only
/** One choice in a single-choice list (gender, intention): a radio for screen readers. */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, PressableScale, Text, useTheme } from '../../../design';

interface Props {
  label: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
}

export function OptionCard({ label, description, selected, onPress }: Readonly<Props>) {
  const { colors, space, radius } = useTheme();
  const restOrPressed = (pressed: boolean) => (pressed ? colors.surfaceMuted : colors.surface);
  return (
    <PressableScale
      accessibilityRole="radio"
      accessibilityLabel={description ? `${label}. ${description}` : label}
      accessibilityState={{ selected, checked: selected }}
      haptic="selection"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          borderRadius: radius.md,
          paddingHorizontal: space.lg,
          paddingVertical: space.md,
          borderColor: selected ? colors.primary : colors.border,
          backgroundColor: selected ? colors.primarySoft : restOrPressed(pressed),
        },
      ]}
    >
      <View style={styles.text}>
        <Text variant="headline" color={selected ? 'onPrimarySoft' : 'text'}>
          {label}
        </Text>
        {description ? (
          <Text variant="callout" color={selected ? 'onPrimarySoft' : 'textSecondary'} style={{ marginTop: space.xxs }}>
            {description}
          </Text>
        ) : null}
      </View>
      {selected ? <Icon name="checkCircle" size={24} color="onPrimarySoft" /> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, minHeight: 56 },
  text: { flex: 1 },
});
