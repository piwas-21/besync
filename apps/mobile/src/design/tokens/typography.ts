import type { TextStyle } from 'react-native';

export type FontFamilyKey = 'display' | 'text';

/** One place to switch fonts: T-068 loads Fraunces/Inter and fills these in. undefined = system font. */
export const fontFamilies: Record<FontFamilyKey, string | undefined> = {
  display: undefined,
  text: undefined,
};

export interface TypeRole {
  family: FontFamilyKey;
  fontSize: number;
  lineHeight: number;
  fontWeight: NonNullable<TextStyle['fontWeight']>;
  letterSpacing: number;
}

const role = (
  family: FontFamilyKey,
  fontSize: number,
  lineHeight: number,
  fontWeight: TypeRole['fontWeight'],
  letterSpacing = 0,
): TypeRole => ({ family, fontSize, lineHeight, fontWeight, letterSpacing });

export const typography = {
  display: role('display', 34, 40, '600'),
  title1: role('display', 28, 34, '600'),
  title2: role('display', 22, 28, '600'),
  prompt: role('display', 24, 32, '400'),
  headline: role('text', 17, 24, '600'),
  body: role('text', 16, 24, '400'),
  callout: role('text', 15, 22, '400'),
  label: role('text', 13, 18, '600', 0.26),
  caption: role('text', 12, 16, '400'),
} as const;

export type TypeRoleName = keyof typeof typography;

export const displayRoles: readonly TypeRoleName[] = ['display', 'title1', 'title2', 'prompt'];
