import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Button, Text, motion, screenGutter, useTheme } from '../../design';

/** Where the mark sits: under the header's likes line (arrow up, left) or above the Sync Signal button (arrow down, centre). */
export type CoachAnchor = 'header' | 'signal';

interface Props {
  anchor: CoachAnchor;
  text: string;
  dismissLabel: string;
  onDismiss: () => void;
  /** Distance of the bubble from the top (header) or from the bottom (signal) of the screen it floats over. */
  offset: number;
}

const ARROW = 12;
const MAX_WIDTH = 320;
/** The header arrow points at the start of the subtitle under the title. */
const HEADER_ARROW_LEFT = 24;

/**
 * A compact first-use tip anchored to its control. It floats over the screen (absolute), so it never
 * pushes the layout, and a tap anywhere (or "Got it") dismisses it. One at a time: the caller decides which.
 */
export function CoachMark({ anchor, text, dismissLabel, onDismiss, offset }: Readonly<Props>) {
  const { colors, radius, space, elevation, reduceMotion } = useTheme();
  const up = anchor === 'header';
  const arrow = (
    <View
      testID="coach-arrow"
      style={{
        width: ARROW,
        height: ARROW,
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
        transform: [{ rotate: '45deg' }],
        // Only the two edges that face away from the bubble show.
        ...(up ? { borderRightWidth: 0, borderBottomWidth: 0 } : { borderLeftWidth: 0, borderTopWidth: 0 }),
        ...(up ? { marginBottom: -ARROW / 2, marginLeft: HEADER_ARROW_LEFT } : { marginTop: -ARROW / 2, alignSelf: 'center' }),
        zIndex: 1,
      }}
    />
  );
  const bubble = (
    <View
      style={[
        elevation.float,
        {
          flexDirection: 'row',
          alignItems: 'center',
          maxWidth: MAX_WIDTH,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          paddingLeft: space.md,
          paddingVertical: space.xxs,
        },
      ]}
    >
      <Text variant="callout" style={{ flexShrink: 1 }}>
        {text}
      </Text>
      <Button label={dismissLabel} variant="quiet" size="sm" onPress={onDismiss} />
    </View>
  );

  return (
    <View testID="coach-mark-layer" pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {/* The whole screen is the dismiss target; it is not a second "Got it" for screen readers. */}
      <Pressable
        testID="coach-dismiss-area"
        accessible={false}
        accessibilityRole="button"
        accessibilityLabel={dismissLabel}
        style={StyleSheet.absoluteFill} onPress={onDismiss} />
      <Animated.View
        testID="coach-mark"
        accessibilityLiveRegion="polite"
        entering={reduceMotion ? undefined : FadeIn.duration(motion.durations.base)}
        pointerEvents="box-none"
        style={
          up
            ? { position: 'absolute', left: screenGutter, top: offset }
            : { position: 'absolute', left: screenGutter, right: screenGutter, bottom: offset, alignItems: 'center' }
        }
      >
        {up ? arrow : null}
        {bubble}
        {up ? null : arrow}
      </Animated.View>
    </View>
  );
}
