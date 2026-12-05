import React, { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTheme } from '../ThemeContext';
import { elevation } from '../tokens/elevation';
import { minTouchTarget } from '../tokens/layout';
import { PressableScale } from './PressableScale';
import { Text } from './Text';

export interface Segment {
  id: string;
  label: string;
  testID?: string;
}

interface Props {
  segments: readonly Segment[];
  value: string;
  onChange: (id: string) => void;
  /** Names the group for screen readers ("Filter tabs"). */
  accessibilityLabel: string;
  /** `sm` is the compact unit switch; its segments keep a 44 pt touch height through hit slop. */
  size?: 'md' | 'sm';
  testID?: string;
}

const PADDING = 4;
const HEIGHT: Record<NonNullable<Props['size']>, number> = { md: minTouchTarget, sm: 32 };

/**
 * Equal-width segments over a muted, hairline-bordered track, with one raised surface thumb that
 * slides to the chosen segment (spring, instant under Reduce Motion). The chosen label uses the
 * text colour, the others the secondary text colour; terracotta stays for primary actions. One
 * selection haptic per change.
 */
export function SegmentedControl({ segments, value, onChange, accessibilityLabel, size = 'md', testID }: Readonly<Props>) {
  const { colors, radius, reduceMotion, motion } = useTheme();
  const [width, setWidth] = useState(0);
  const count = Math.max(1, segments.length);
  const segmentWidth = Math.max(0, (width - PADDING * 2) / count);
  const index = Math.max(0, segments.findIndex((segment) => segment.id === value));
  const x = useSharedValue(index * segmentWidth);

  useEffect(() => {
    const target = index * segmentWidth;
    x.value = reduceMotion ? target : withSpring(target, motion.springs.control);
  }, [index, segmentWidth, reduceMotion, motion, x]);

  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const height = HEIGHT[size];

  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      onLayout={onLayout}
      style={[
        styles.track,
        {
          padding: PADDING,
          borderRadius: radius.full,
          backgroundColor: colors.surfaceMuted,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
        },
      ]}
    >
      <Animated.View
        testID={testID ? `${testID}-thumb` : undefined}
        pointerEvents="none"
        style={[
          styles.thumb,
          // A quiet raised thumb: terracotta stays for primary actions only (spec §0).
          { width: segmentWidth, height, borderRadius: radius.full, backgroundColor: colors.surface, ...elevation.card },
          thumbStyle,
        ]}
      />
      {segments.map((segment) => {
        const active = segment.id === value;
        return (
          <PressableScale
            key={segment.id}
            testID={segment.testID}
            accessibilityRole="tab"
            accessibilityLabel={segment.label}
            accessibilityState={{ selected: active }}
            haptic={active ? undefined : 'selection'}
            hitSlop={size === 'sm' ? { top: 6, bottom: 6, left: 0, right: 0 } : undefined}
            onPress={() => onChange(segment.id)}
            style={[styles.segment, { height, borderRadius: radius.full }]}
          >
            <Text variant="label" color={active ? 'text' : 'textSecondary'}>
              {segment.label}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row' },
  thumb: { position: 'absolute', top: PADDING, left: PADDING },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
