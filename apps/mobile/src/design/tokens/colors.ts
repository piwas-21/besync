import { darkPalette, lightPalette, vaultPalette } from './palette';

export interface ColorRoles {
  bg: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  borderStrong: string;
  primary: string;
  onPrimary: string;
  primaryPressed: string;
  primarySoft: string;
  onPrimarySoft: string;
  trust: string;
  trustSoft: string;
  onTrustSoft: string;
  warnSoft: string;
  onWarnSoft: string;
  danger: string;
  onDanger: string;
  overlay: string;
  vault: string;
  vaultSurface: string;
  vaultText: string;
  vaultMuted: string;
  seal: string;
}

export type ColorRole = keyof ColorRoles;
export type ColorScheme = 'light' | 'dark';

const p = lightPalette;
const d = darkPalette;

export const lightColors: Readonly<ColorRoles> = {
  bg: p.ground,
  surface: p.surface,
  surfaceMuted: p.ground,
  text: p.ink,
  textSecondary: p.inkSoft,
  textMuted: p.inkMuted,
  border: p.line,
  borderStrong: p.lineStrong,
  primary: p.sync,
  onPrimary: p.white,
  primaryPressed: p.syncPressed,
  primarySoft: p.syncSoft,
  onPrimarySoft: p.syncPressed,
  trust: p.trust,
  trustSoft: p.trustSoft,
  onTrustSoft: p.trust,
  warnSoft: p.warnSoft,
  onWarnSoft: p.warnText,
  danger: p.danger,
  onDanger: p.white,
  overlay: 'rgba(21, 23, 42, 0.5)',
  ...vaultPalette,
};

export const darkColors: Readonly<ColorRoles> = {
  bg: d.ground,
  surface: d.surface,
  surfaceMuted: d.surfaceMuted,
  text: d.ink,
  textSecondary: d.inkSoft,
  textMuted: d.inkMuted,
  border: d.line,
  borderStrong: d.lineStrong,
  primary: d.sync,
  onPrimary: d.onSync,
  primaryPressed: d.syncPressed,
  primarySoft: d.syncSoft,
  onPrimarySoft: d.syncSoftText,
  trust: d.trust,
  trustSoft: d.trustSoft,
  onTrustSoft: d.trust,
  warnSoft: d.warnSoft,
  onWarnSoft: d.warnText,
  danger: d.danger,
  onDanger: d.onDanger,
  overlay: 'rgba(0, 0, 0, 0.65)',
  ...vaultPalette,
};

export const colorSchemes: Readonly<Record<ColorScheme, Readonly<ColorRoles>>> = {
  light: lightColors,
  dark: darkColors,
};
