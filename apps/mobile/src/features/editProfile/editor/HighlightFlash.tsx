import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useTheme } from '../../../design';
import { HIGHLIGHT_MS } from './useEditorAnchors';

interface Props {
  active: boolean;
  /** Match the corners of what it sits behind. */
  borderRadius?: number;
}

/**
 * A soft primary wash behind a row or section that fades out over about 1.2 s. With Reduce Motion
 * it appears and disappears without animating. It never takes touches and is hidden from screen readers.
 */
export function HighlightFlash({ active, borderRadius = 0 }: Readonly<Props>) {
  const { colors, reduceMotion } = useTheme();
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      opacity.setValue(0);
      return undefined;
    }
    opacity.setValue(1);
    if (reduceMotion) return undefined;
    const animation = Animated.timing(opacity, { toValue: 0, duration: HIGHLIGHT_MS - 100, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [active, reduceMotion, opacity]);

  return (
    <Animated.View
      testID="highlight-flash"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { borderRadius, backgroundColor: colors.primarySoft, opacity }]}
    />
  );
}
