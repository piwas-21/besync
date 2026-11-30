import React from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, minTouchTarget, useTheme } from '../../../design';

interface Props {
  /** Filters that narrow the deck right now; 0 shows no count. */
  count: number;
  accessibilityLabel: string;
  onPress: () => void;
}

/** The Discover filter button: a sliders icon with the number of active filters. */
export function FilterButton({ count, accessibilityLabel, onPress }: Props) {
  const { colors, radius, space } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID="discover-filter-button"
      onPress={onPress}
      style={{
        minWidth: minTouchTarget,
        height: minTouchTarget,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
      }}
    >
      <Icon name="sliders" size={22} />
      {count > 0 ? (
        <View
          testID="discover-filter-count"
          style={{
            marginLeft: space.xxs,
            minWidth: 20,
            height: 20,
            paddingHorizontal: space.xxs,
            borderRadius: radius.full,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text variant="caption" color="onPrimary">
            {count}
          </Text>
        </View>
      ) : null}
    </PressableScale>
  );
}
