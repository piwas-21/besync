import type { TextStyle } from 'react-native';
import { Fraunces_400Regular, Fraunces_600SemiBold } from '@expo-google-fonts/fraunces';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import type { FontFamilyKey } from './tokens/typography';

/** Font files loaded once at the app root with expo-font's useFonts. */
export const fontAssets = {
  Fraunces_400Regular,
  Fraunces_600SemiBold,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
} as const;

type FaceWeight = '400' | '500' | '600';

/** Fraunces ships only 400 and 600 here; a 500 display weight deliberately uses Regular. */
const FACES: Record<FontFamilyKey, Record<FaceWeight, keyof typeof fontAssets>> = {
  display: { '400': 'Fraunces_400Regular', '500': 'Fraunces_400Regular', '600': 'Fraunces_600SemiBold' },
  text: { '400': 'Inter_400Regular', '500': 'Inter_500Medium', '600': 'Inter_600SemiBold' },
};

function toFaceWeight(weight: TextStyle['fontWeight']): FaceWeight {
  const w = String(weight ?? '400');
  if (w === 'bold' || Number(w) >= 600) return '600';
  if (w === '500') return '500';
  return '400';
}

/**
 * Each weight is its own font file, so the family name carries the weight (Android ignores
 * fontWeight on custom fonts). Returns undefined until fonts are loaded: the system font is used.
 */
export function resolveFontFamily(
  family: FontFamilyKey,
  weight: TextStyle['fontWeight'],
  fontsReady: boolean,
): string | undefined {
  if (!fontsReady) return undefined;
  return FACES[family][toFaceWeight(weight)];
}
