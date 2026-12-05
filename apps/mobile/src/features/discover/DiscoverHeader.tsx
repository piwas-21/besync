import React from 'react';
import { View } from 'react-native';
import { Icon, PressableScale, Text, minTouchTarget, screenGutter, useTheme } from '../../design';

interface Props {
  title: string;
  /** Small secondary line under the title ("9 likes left today"); left out when there is none. */
  subtitle?: string;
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
const FILTER_ICON_SIZE = 24;

/** The one filter control: a sliders icon in a 44pt target, with the active count as a small badge. */
function FilterIconButton({
  count,
  accessibilityLabel,
  onPress,
}: Readonly<{
  count: number;
  accessibilityLabel: string;
  onPress: () => void;
}>) {
  const { colors, radius } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      testID="discover-filter-button"
      onPress={onPress}
      style={{
        width: minTouchTarget,
        height: minTouchTarget,
        alignItems: 'center',
        justifyContent: 'center',
        // The 44pt target reaches past the gutter: the glyph's right edge lines up with the cards'.
        marginRight: -(minTouchTarget - FILTER_ICON_SIZE) / 2,
      }}
    >
      <Icon name="filters" size={FILTER_ICON_SIZE} />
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
 * Solid app header above the Discover card, in the same style as the other tab titles: the title
 * with a small line under it on the left, one icon-only filter button on the right, optically
 * centred with the title block. Same 20pt gutter as the cards; nothing of it floats over a photo.
 */
export function DiscoverHeader({
  title,
  subtitle,
  insetTop,
  filterCount,
  filterLabel,
  onFilters,
  scrolled = false,
}: Readonly<Props>) {
  const { colors, space } = useTheme();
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
      <View
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: space.md }}
      >
        <View style={{ flexShrink: 1 }}>
          <Text variant="title1" accessibilityRole="header" numberOfLines={1}>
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
    </View>
  );
}
