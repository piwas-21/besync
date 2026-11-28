import React, { useRef } from 'react';
import { Animated, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../ThemeContext';

const PRESSED_SCALE = 0.97;

export interface PressableScaleProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
}

export function PressableScale({ style, onPressIn, onPressOut, children, ...rest }: PressableScaleProps) {
  const { reduceMotion, motion } = useTheme();
  const scale = useRef(new Animated.Value(1)).current;

  const animate = (to: number) => {
    if (reduceMotion) return;
    Animated.timing(scale, { toValue: to, duration: motion.durations.fast, useNativeDriver: true }).start();
  };

  return (
    // a11y-ignore: generic wrapper, role and label are supplied by callers through props
    <Pressable
      {...rest}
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
        <Animated.View style={[style, { transform: [{ scale }] }]}>
          {typeof children === 'function' ? children(state) : children}
        </Animated.View>
      )}
    </Pressable>
  );
}

