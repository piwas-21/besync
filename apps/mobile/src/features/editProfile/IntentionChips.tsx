import React from 'react';
import { View } from 'react-native';
import { INTENTION_OPTIONS, type DatingMode } from '../../constants/intentionBadge';
import { PressableScale, Text, useTheme } from '../../design';
import { t } from '../../i18n';

interface Props {
  value: DatingMode;
  onChange: (mode: DatingMode) => void;
}

/** The "Looking for" choice: one radio chip per dating mode; the chosen one takes the mode's colour. */
export function IntentionChips({ value, onChange }: Props) {
  const { colors, space, radius } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }} accessibilityRole="radiogroup">
      {INTENTION_OPTIONS.map((option) => {
        const selected = value === option.value;
        const label = t(`editProfile.intention.${option.value}`);
        return (
          <PressableScale
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option.value)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              minHeight: 44,
              gap: space.xxs,
              paddingHorizontal: space.sm,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: selected ? option.config.color : colors.border,
              backgroundColor: selected ? option.config.bgColor : colors.surface,
            }}
          >
            <Text variant="callout">{option.config.icon}</Text>
            {/* The mode colour marks the chip's border and tint; the label stays a readable text role. */}
            <Text variant="label" color={selected ? 'text' : 'textSecondary'}>
              {label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}
