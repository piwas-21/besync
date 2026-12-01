import { darkPalette, lightPalette, mediaPalette, vaultPalette } from './palette';

export interface ColorRoles {
  bg: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  borderStrong: string;
  /** Non-text control edges and off states (switch track, chip outline, inactive slider track): 3:1. */
  controlOff: string;
  /** The switch knob: white in both schemes. */
  controlKnob: string;
  primary: string;
  onPrimary: string;
  primaryPressed: string;
  primarySoft: string;
  onPrimarySoft: string;
  /** The Sync Signal accent (gold): a fill that holds 3:1 on the surface and the ground. */
  accent: string;
  /** Icon or text on the accent fill: dark ink in both schemes (4.5:1). */
  onAccent: string;
  trust: string;
  trustSoft: string;
  onTrustSoft: string;
  warnSoft: string;
  onWarnSoft: string;
  danger: string;
  dangerSoft: string;
  onDanger: string;
  overlay: string;
  vault: string;
  vaultSurface: string;
  vaultText: string;
  vaultMuted: string;
  seal: string;
  vaultControlOff: string;
  /** Text and icons laid over a photo (on top of the scrim). */
  onMedia: string;
  /** Gradient end colour behind text on a photo; use it with a stop opacity. */
  scrim: string;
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
  controlOff: p.control,
  controlKnob: p.white,
  primary: p.sync,
  onPrimary: p.white,
  primaryPressed: p.syncPressed,
  primarySoft: p.syncSoft,
  onPrimarySoft: p.syncPressed,
  accent: p.gold,
  onAccent: p.ink,
  trust: p.trust,
  trustSoft: p.trustSoft,
  onTrustSoft: p.trust,
  warnSoft: p.warnSoft,
  onWarnSoft: p.warnText,
  danger: p.danger,
  dangerSoft: p.dangerSoft,
  onDanger: p.white,
  overlay: 'rgba(21, 23, 42, 0.5)',
  ...vaultPalette,
  ...mediaPalette,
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
  controlOff: d.control,
  controlKnob: d.white,
  primary: d.sync,
  onPrimary: d.onSync,
  primaryPressed: d.syncPressed,
  primarySoft: d.syncSoft,
  onPrimarySoft: d.syncSoftText,
  accent: d.gold,
  onAccent: d.onSync,
  trust: d.trust,
  trustSoft: d.trustSoft,
  onTrustSoft: d.trust,
  warnSoft: d.warnSoft,
  onWarnSoft: d.warnText,
  danger: d.danger,
  dangerSoft: d.dangerSoft,
  onDanger: d.onDanger,
  overlay: 'rgba(0, 0, 0, 0.65)',
  ...vaultPalette,
  ...mediaPalette,
};

export const colorSchemes: Readonly<Record<ColorScheme, Readonly<ColorRoles>>> = {
  light: lightColors,
  dark: darkColors,
};
