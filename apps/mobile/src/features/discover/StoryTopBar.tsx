import React from 'react';
import { View } from 'react-native';
import { GlassSurface, Icon, PressableScale, Text, minTouchTarget, screenGutter, useTheme } from '../../design';

interface Props {
  /** "3 of 10 in today's set"; leave empty on a plain profile. */
  label?: string;
  /** Distance from the top of the screen to keep clear (status bar). */
  insetTop: number;
  onOverflow: () => void;
  /** Extra control before the overflow button (the Discover filter button). */
  trailing?: React.ReactNode;
}

/** Floating glass bar over the hero: where you are in today's set, and the report/block overflow. */
export function StoryTopBar({ label, insetTop, onOverflow, trailing }: Props) {
  const { radius, space } = useTheme();
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: insetTop + space.xs,
        right: screenGutter,
        ...(label ? { left: screenGutter } : null),
      }}
    >
      <GlassSurface
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: label ? 'space-between' : 'flex-end',
          minHeight: minTouchTarget,
          borderRadius: radius.full,
          overflow: 'hidden',
          paddingLeft: label ? space.md : 0,
        }}
      >
        {label ? <Text variant="label" style={{ flex: 1 }}>{label}</Text> : null}
        {trailing}
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel="More options"
          onPress={onOverflow}
          style={{
            width: minTouchTarget,
            height: minTouchTarget,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="more-horizontal" size={22} />
        </PressableScale>
      </GlassSurface>
    </View>
  );
}
