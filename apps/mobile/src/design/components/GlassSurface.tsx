import React from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import type { GlassViewProps } from 'expo-glass-effect';
import { useTheme } from '../ThemeContext';

interface Props {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export type GlassMode = 'liquid' | 'blur' | 'solid';

/**
 * Glass only for chrome (tab bar, sticky action bar, sheets), never for content.
 * iOS 26+: Liquid Glass. Older iOS: blur. Android and Reduce Transparency: solid surface
 * (blur is costly on mid-range Android and hurts legibility).
 */
export function glassMode(platform: string, liquidAvailable: boolean, reduceTransparency: boolean): GlassMode {
  if (reduceTransparency || platform !== 'ios') return 'solid';
  return liquidAvailable ? 'liquid' : 'blur';
}

type GlassViewComponent = React.ComponentType<GlassViewProps>;
let glassCache: { view: GlassViewComponent | null } | null = null;

/**
 * expo-glass-effect registers its native view when the module is first evaluated, so it is
 * loaded lazily: an iOS build or Expo Go without the native module must fall back, not crash.
 */
function loadLiquidGlass(): GlassViewComponent | null {
  if (glassCache) return glassCache.view;
  let view: GlassViewComponent | null = null;
  if (Platform.OS === 'ios') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('expo-glass-effect') as typeof import('expo-glass-effect');
      view = mod.isLiquidGlassAvailable() ? (mod.GlassView as GlassViewComponent) : null;
    } catch {
      view = null;
    }
  }
  glassCache = { view };
  return view;
}

export function GlassSurface({ children, style, testID }: Readonly<Props>) {
  const { colors, scheme, reduceTransparency } = useTheme();
  const LiquidGlass = loadLiquidGlass();
  const mode = glassMode(Platform.OS, LiquidGlass !== null, reduceTransparency);

  if (mode === 'liquid' && LiquidGlass) {
    return (
      <LiquidGlass testID={testID} glassEffectStyle="regular" colorScheme={scheme} style={style}>
        {children}
      </LiquidGlass>
    );
  }
  if (mode === 'blur') {
    return (
      <BlurView testID={testID} intensity={60} tint={scheme === 'dark' ? 'dark' : 'light'} style={style}>
        {children}
      </BlurView>
    );
  }
  return (
    <View testID={testID} style={[{ backgroundColor: colors.surface, borderColor: colors.border }, style]}>
      {children}
    </View>
  );
}
