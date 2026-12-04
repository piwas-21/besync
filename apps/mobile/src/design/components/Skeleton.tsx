import React, { useEffect, useRef } from 'react';
import { Animated, type DimensionValue } from 'react-native';
import { useTheme } from '../ThemeContext';

interface Props {
  width?: DimensionValue;
  height?: number;
}

export function Skeleton({ width = '100%', height = 16 }: Readonly<Props>) {
  const { colors, radius, reduceMotion, motion } = useTheme();
  const opacity = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    if (reduceMotion) {
      opacity.setValue(0.6);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: motion.durations.slow * 2, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.6, duration: motion.durations.slow * 2, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, motion, opacity]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width, height, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted, opacity }}
    />
  );
}
