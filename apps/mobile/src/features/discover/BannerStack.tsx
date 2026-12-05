import React from 'react';
import { View } from 'react-native';
import { screenGutter, useTheme } from '../../design';

interface Props {
  /** Distance from the top of the screen (the safe-area inset plus the banner gap). */
  top: number;
  children: React.ReactNode;
}

/**
 * The one place the deck's banners (match, gone notice, paused notice) are positioned. They are laid
 * out in a column inside it, so they never sit on top of each other. The container lets touches
 * through (`box-none`); a banner that is not interactive opts out itself with `pointerEvents="none"`.
 */
export function BannerStack({ top, children }: Readonly<Props>) {
  const { space } = useTheme();
  return (
    <View
      testID="banner-stack"
      pointerEvents="box-none"
      style={{ position: 'absolute', top, left: screenGutter, right: screenGutter, gap: space.sm }}
    >
      {children}
    </View>
  );
}
