import React from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, useTheme } from '../../../design';

export interface ChoiceOption {
  value: string;
  label: string;
  /** One quiet line under the label. */
  description?: string;
}

interface Props {
  options: readonly ChoiceOption[];
  selected: string | null;
  onSelect: (value: string) => void;
}

/** A radio list: every row at least 52pt, the chosen one marked with a check as well as its state. */
export function OptionList({ options, selected, onSelect }: Readonly<Props>) {
  const { colors, radius, space } = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={{ gap: space.xxs }}>
      {options.map((option) => {
        const checked = option.value === selected;
        return (
          <PressableScale
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.description ? `${option.label}. ${option.description}` : option.label}
            accessibilityState={{ checked }}
            haptic="selection"
            onPress={() => onSelect(option.value)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              minHeight: 52,
              gap: space.sm,
              paddingVertical: space.xs,
              paddingHorizontal: space.sm,
              borderRadius: radius.md,
              backgroundColor: checked ? colors.primarySoft : 'transparent',
            }}
          >
            <View style={{ flex: 1 }}>
              <Text variant="body" color={checked ? 'onPrimarySoft' : 'text'}>
                {option.label}
              </Text>
              {option.description ? (
                <Text variant="caption" color={checked ? 'onPrimarySoft' : 'textSecondary'}>
                  {option.description}
                </Text>
              ) : null}
            </View>
            {checked ? <Icon name="check" size={20} color="onPrimarySoft" /> : null}
          </PressableScale>
        );
      })}
    </View>
  );
}
