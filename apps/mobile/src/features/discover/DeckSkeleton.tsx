import React from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Skeleton, minTouchTarget, screenGutter, useTheme } from '../../design';
import { HERO_HEIGHT_RATIO } from './layout';

const VITAL_WIDTHS = [132, 104, 120, 96] as const;
const CARD_HEIGHT = 140;

/** A grey block with the same radius the real piece has, so the skeleton and the card line up. */
function Block({ height, width = '100%', round }: Readonly<{ height: number; width?: number | `${number}%`; round: number }>) {
  return (
    <View style={{ width, height, borderRadius: round, overflow: 'hidden' }}>
      <Skeleton height={height} />
    </View>
  );
}

/**
 * What the card will look like, while it loads: the hero with its rounded bottom, the vitals row
 * and one item card. The caller shows it only after 300 ms (useAfterDelay).
 */
export function DeckSkeleton() {
  const { height } = useWindowDimensions();
  const { radius, space } = useTheme();
  return (
    // The loading wrapper around it already carries the "Finding people" label.
    <View testID="deck-skeleton" style={{ flex: 1 }}>
      <Block height={Math.round(height * HERO_HEIGHT_RATIO)} round={radius.lg} />
      <View style={{ flexDirection: 'row', paddingHorizontal: screenGutter, paddingTop: space.md }}>
        {VITAL_WIDTHS.map((width) => (
          <View key={width} style={{ marginRight: space.xs }}>
            <Block height={minTouchTarget} width={width} round={radius.full} />
          </View>
        ))}
      </View>
      <View style={{ paddingHorizontal: screenGutter, paddingTop: space.lg }}>
        <Block height={CARD_HEIGHT} round={radius.lg} />
      </View>
    </View>
  );
}
