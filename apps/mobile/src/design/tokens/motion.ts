export interface SpringConfig {
  damping: number;
  stiffness: number;
  mass: number;
}

export const durations = { fast: 150, base: 250, slow: 400 } as const;

export const easing = {
  standard: 'ease-in-out',
  enter: 'ease-out',
  exit: 'ease-in',
} as const;

export const springs: Record<'gentle' | 'snappy' | 'control', SpringConfig> = {
  gentle: { damping: 20, stiffness: 120, mass: 1 },
  snappy: { damping: 18, stiffness: 260, mass: 0.8 },
  /** Switch knob and segmented thumb: settles in about 200 ms. */
  control: { damping: 26, stiffness: 520, mass: 1 },
};

export const motion = { durations, easing, springs } as const;

/** Reduce-motion variant: every duration is zero. */
export const reducedMotion = {
  durations: { fast: 0, base: 0, slow: 0 },
  easing,
  springs,
} as const;

export type Motion = typeof motion | typeof reducedMotion;
