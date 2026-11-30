import React from 'react';
import { View } from 'react-native';
import { Button, Icon, PressableScale, Text, minTouchTarget, screenGutter, useTheme } from '../../design';

/** A one-time explanation under the header; the caller decides when it is shown. */
export interface HeaderTip {
  text: string;
  dismissLabel: string;
  onDismiss: () => void;
}

interface Props {
  title: string;
  /** Small secondary line under the title ("9 likes left today"); left out when there is none. */
  subtitle?: string;
  tip?: HeaderTip | null;
  /** Status bar / notch height: the header is a solid bar that starts below it. */
  insetTop: number;
  /** Filters that narrow the deck right now; 0 shows no badge. */
  filterCount: number;
  filterLabel: string;
  onFilters: () => void;
  /** A hairline under the bar while the content has scrolled. */
  scrolled?: boolean;
}

const BADGE_SIZE = 18;

/** The one filter control: a sliders icon in a 44pt target, with the active count as a small badge. */
function FilterIconButton({
  count,
  accessibilityLabel,
  onPress,
}: {
  count: number;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const { colors, radius } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID="discover-filter-button"
      onPress={onPress}
      style={{ width: minTouchTarget, height: minTouchTarget, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name="filters" size={22} />
      {count > 0 ? (
        <View
          testID="discover-filter-count"
          // The button is one accessible element whose label already says how many are active.
          style={{
            position: 'absolute',
            top: 4,
            right: 2,
            minWidth: BADGE_SIZE,
            height: BADGE_SIZE,
            paddingHorizontal: 4,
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

/**
 * Solid app header above the Discover card: the title in the display font with a small line under
 * it on the left, one icon-only filter button on the right. Nothing of it floats over a photo.
 */
export function DiscoverHeader({
  title,
  subtitle,
  tip,
  insetTop,
  filterCount,
  filterLabel,
  onFilters,
  scrolled = false,
}: Props) {
  const { colors, radius, space } = useTheme();
  return (
    <View
      testID="discover-header"
      style={{
        paddingTop: insetTop,
        paddingHorizontal: screenGutter,
        paddingBottom: space.xs,
        backgroundColor: colors.bg,
        borderBottomWidth: 1,
        borderBottomColor: scrolled ? colors.border : 'transparent',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexShrink: 1, paddingVertical: space.xs }}>
          <Text variant="title2" accessibilityRole="header" numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="callout" color="textSecondary" testID="discover-likes-left" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <FilterIconButton count={filterCount} accessibilityLabel={filterLabel} onPress={onFilters} />
      </View>
      {tip ? (
        <View
          testID="today-tip"
          style={{
            alignSelf: 'flex-start',
            marginTop: space.xs,
            maxWidth: 320,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
            paddingLeft: space.md,
            paddingVertical: space.xs,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <Text variant="callout" style={{ flexShrink: 1 }}>
            {tip.text}
          </Text>
          <Button label={tip.dismissLabel} variant="quiet" size="sm" onPress={tip.onDismiss} />
        </View>
      ) : null}
    </View>
  );
}
