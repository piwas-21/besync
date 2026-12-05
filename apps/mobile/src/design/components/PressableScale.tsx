import React, { useState } from 'react';
import { Pressable, type GestureResponderEvent, type PressableProps, type PressableStateCallbackType } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { haptics } from '../haptics';
import { useTheme } from '../ThemeContext';

const PRESSED_SCALE = 0.97;
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** selection = light tick (chips, segments); commit = light impact when sending a like or a Sync Signal. */
export type HapticKind = 'selection' | 'commit';

export interface PressableScaleProps extends PressableProps {
  accessibilityRole: NonNullable<PressableProps['accessibilityRole']>;
  accessibilityLabel: string;
  haptic?: HapticKind;
  /** How far the element shrinks while pressed (default 0.97; the round action buttons use 0.94). */
  pressedScale?: number;
}

/** selection and commit go through the haptics helper (it never throws). */
function playHaptic(kind: HapticKind | undefined): void {
  if (kind === 'commit') haptics.lightImpact();
  else if (kind === 'selection') haptics.selection();
}

/** The whole element scales on press (UI thread, spring); instant under Reduce Motion. */
export function PressableScale({
  accessibilityRole,
  accessibilityLabel,
  haptic,
  pressedScale = PRESSED_SCALE,
  onPress,
  onPressIn,
  onPressOut,
  style,
  children,
  ...rest
}: Readonly<PressableScaleProps>) {
  const { reduceMotion, motion } = useTheme();
  const scale = useSharedValue(1);
  const [pressed, setPressed] = useState(false);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const animate = (to: number) => {
    scale.value = reduceMotion ? to : withSpring(to, motion.springs.snappy);
  };

  const state: PressableStateCallbackType = { pressed } as PressableStateCallbackType;
  const resolvedStyle = typeof style === 'function' ? style(state) : style;

  return (
    <AnimatedPressable
      {...rest}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      onPressIn={(e: GestureResponderEvent) => {
        setPressed(true);
        animate(pressedScale);
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        setPressed(false);
        animate(1);
        onPressOut?.(e);
      }}
      onPress={(e: GestureResponderEvent) => {
        playHaptic(haptic);
        onPress?.(e);
      }}
      style={[resolvedStyle, animatedStyle]}
    >
      {typeof children === 'function' ? children(state) : children}
    </AnimatedPressable>
  );
}
