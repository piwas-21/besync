import React, { useRef } from 'react';
import { Animated, Pressable, type PressableProps } from 'react-native';
import { useTheme } from '../ThemeContext';

const PRESSED_SCALE = 0.97;

export interface PressableScaleProps extends PressableProps {
  accessibilityRole: NonNullable<PressableProps['accessibilityRole']>;
  accessibilityLabel: string;
}

/** Layout style lives on the Pressable; only the press transform is animated on the inner view. */
export function PressableScale({ accessibilityRole, accessibilityLabel, onPressIn, onPressOut, children, ...rest }: PressableScaleProps) {
  const { reduceMotion, motion } = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const animate = (to: number) => {
    if (reduceMotion) {
      scale.setValue(to);
      return;
    }
    Animated.timing(scale, { toValue: to, duration: motion.durations.fast, useNativeDriver: true }).start();
  };

  return (
    <Pressable
      {...rest}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      onPressIn={(e) => {
        animate(PRESSED_SCALE);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        animate(1);
        onPressOut?.(e);
      }}
    >
      {(state) => (
        <Animated.View style={{ transform: [{ scale }] }}>
          {typeof children === 'function' ? children(state) : children}
        </Animated.View>
      )}
    </Pressable>
  );
}
