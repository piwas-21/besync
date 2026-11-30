import React from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, minTouchTarget, useTheme } from '../../../design';
import { t } from '../../../i18n';

interface Props {
  /** Filters that narrow the deck right now; 0 shows no count. */
  count: number;
  accessibilityLabel: string;
  onPress: () => void;
}

/** The Discover filter button: a sliders icon and the word "Filters", with the number of active filters. */
export function FilterButton({ count, accessibilityLabel, onPress }: Props) {
  const { space } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID="discover-filter-button"
      onPress={onPress}
      style={{
        minWidth: minTouchTarget,
        minHeight: minTouchTarget,
        paddingHorizontal: space.sm,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
      }}
    >
      <Icon name="sliders" size={18} />
      <View style={{ marginLeft: space.xs }}>
        {count > 0 ? (
          <View testID="discover-filter-count">
            <Text variant="label">{t('discover.filters.button.labelActive', { count })}</Text>
          </View>
        ) : (
          <Text variant="label">{t('discover.filters.button.label')}</Text>
        )}
      </View>
    </PressableScale>
  );
}
