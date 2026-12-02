import { colorSchemes, type ColorRoles, type ColorScheme } from './tokens/colors';
import { elevation } from './tokens/elevation';
import { motion, reducedMotion, type Motion } from './tokens/motion';
import { radius } from './tokens/radius';
import { spacing } from './tokens/spacing';
import { typography } from './tokens/typography';

export type SchemePreference = ColorScheme | 'system';

export interface Theme {
  scheme: ColorScheme;
  colors: ColorRoles;
  type: typeof typography;
  space: typeof spacing;
  radius: typeof radius;
  elevation: typeof elevation;
  motion: Motion;
  reduceMotion: boolean;
  /** iOS Reduce Transparency: glass and blur fall back to solid surfaces. */
  reduceTransparency: boolean;
  /** Brand fonts loaded; until then Text uses the system font. */
  fontsReady: boolean;
}

export interface ThemeFlags {
  reduceTransparency?: boolean;
  fontsReady?: boolean;
}

export function resolveScheme(
  preference: SchemePreference,
  system: ColorScheme | null | undefined,
): ColorScheme {
  if (preference === 'light' || preference === 'dark') return preference;
  return system === 'dark' ? 'dark' : 'light';
}

export function createTheme(scheme: ColorScheme, reduceMotion: boolean, flags: ThemeFlags = {}): Theme {
  return {
    scheme,
    colors: colorSchemes[scheme],
    type: typography,
    space: spacing,
    radius,
    elevation,
    motion: reduceMotion ? reducedMotion : motion,
    reduceMotion,
    reduceTransparency: flags.reduceTransparency ?? false,
    fontsReady: flags.fontsReady ?? false,
  };
}
