import React from 'react';
import Svg from 'react-native-svg';
import { useTheme } from '../ThemeContext';
import type { ColorRoles } from '../tokens/colors';

export interface IllustrationProps {
  /** Width and height in points; reads well from 120 to 160. */
  size?: number;
}

/** The two tones every piece draws with: both come from the theme, so light and dark both work. */
export interface Tones {
  /** Main line. */
  a: string;
  /** Second line (the one coming into sync). */
  b: string;
  softA: string;
  softB: string;
  /** Quiet detail strokes. */
  quiet: string;
}

const toneOf = (c: ColorRoles): Tones => ({
  a: c.primary,
  b: c.trust,
  softA: c.primarySoft,
  softB: c.trustSoft,
  quiet: c.borderStrong,
});

export const STROKE = 3;

interface FrameProps extends IllustrationProps {
  children: (tones: Tones) => React.ReactNode;
}

/** Decorative 160x160 canvas: hidden from screen readers (the title next to it says it all). */
export function IllustrationFrame({ size = 140, children }: Readonly<FrameProps>) {
  const { colors } = useTheme();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 160 160"
      fill="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="illustration"
    >
      {children(toneOf(colors))}
    </Svg>
  );
}
