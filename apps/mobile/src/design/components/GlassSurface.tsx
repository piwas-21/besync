import React from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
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

/** The native module is missing in Expo Go and in builds made before it was added: never crash on that. */
function liquidGlassAvailable(): boolean {
  if (Platform.OS !== 'ios') return false;
  try {
    return isLiquidGlassAvailable();
  } catch {
    return false;
  }
}

export function GlassSurface({ children, style, testID }: Props) {
  const { colors, scheme, reduceTransparency } = useTheme();
  const mode = glassMode(Platform.OS, liquidGlassAvailable(), reduceTransparency);

  if (mode === 'liquid') {
    return (
      <GlassView testID={testID} glassEffectStyle="regular" colorScheme={scheme} style={style}>
        {children}
      </GlassView>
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
