/** Raw colours. Screens never import these directly; use semantic roles from colors.ts. */
export const lightPalette = {
  ink: '#15172A',
  inkSoft: '#4A4D63',
  inkMuted: '#6B6E82',
  ground: '#F7F5F1',
  surface: '#FFFFFF',
  line: '#E6E2DA',
  lineStrong: '#CFC9BE',
  /** Off track, input outline, inactive slider track: 3:1 on white and on the ground (WCAG 1.4.11). */
  control: '#8A8377',
  sync: '#C2412D',
  syncPressed: '#9E3323',
  syncSoft: '#FBE9E4',
  /** Sync Signal gold: 3:1 on white and on the ground, dark ink on it reaches 4.5:1. */
  gold: '#B07F0A',
  trust: '#1E6B5E',
  trustSoft: '#E2F1EC',
  warnSoft: '#FFF6E5',
  warnText: '#5A4310',
  danger: '#B3261E',
  dangerSoft: '#FDECEA',
  white: '#FFFFFF',
} as const;

export const darkPalette = {
  ink: '#F3F1EC',
  inkSoft: '#B9BACB',
  inkMuted: '#A0A2B6',
  ground: '#121320',
  surface: '#1C1D2C',
  surfaceMuted: '#252740',
  line: '#2E3048',
  lineStrong: '#464963',
  control: '#767A93',
  sync: '#E8735E',
  syncPressed: '#F08C79',
  syncSoft: '#3A1F1C',
  syncSoftText: '#F6BFB3',
  gold: '#E3B341',
  trust: '#6FCDB8',
  trustSoft: '#12332D',
  warnSoft: '#3A2E12',
  warnText: '#F2D9A0',
  danger: '#F2877E',
  dangerSoft: '#3A1B19',
  onDanger: '#1A0B0A',
  onSync: '#15172A',
  white: '#FFFFFF',
} as const;

/** The vault keeps its own dark look in both schemes. */
export const vaultPalette = {
  vault: '#1D1B2E',
  vaultSurface: '#2A2840',
  vaultText: '#F3EFE6',
  vaultMuted: '#C9C4D6',
  seal: '#D9B26B',
  /** Off track on the vault surface (3:1). */
  vaultControlOff: '#78749A',
} as const;

/** Colours that sit on top of a photo. Same in both schemes: the photo, not the theme, is the ground. */
export const mediaPalette = {
  onMedia: '#FFFFFF',
  scrim: '#0B0C16',
} as const;
