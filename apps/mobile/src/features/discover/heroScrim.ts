/**
 * The scrim under the name on the hero photo (spec section 3, check 5): a gradient from clear at
 * the top to a strong dark at the bottom, so white text keeps 4.5:1 over any photo, even a white one.
 */

/** Share of the hero the scrim covers, measured from the bottom edge. */
export const SCRIM_HEIGHT_RATIO = 0.62;

/** Gradient stops, top (0) to bottom (1): [offset, opacity]. */
export const SCRIM_STOPS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0.35, 0.62],
  [1, 0.92],
];

/**
 * The tallest the name block (name, badges and the bottom gutter) gets, in points. Longer names wrap,
 * but the block is capped by design at two name lines plus one badge row.
 */
export const IDENTITY_MAX_HEIGHT = 160;

/** Scrim opacity at a position 0 (top of the scrim) to 1 (bottom edge). */
export function scrimOpacityAt(position: number): number {
  const p = Math.min(1, Math.max(0, position));
  for (let i = 1; i < SCRIM_STOPS.length; i += 1) {
    const [x0, a0] = SCRIM_STOPS[i - 1];
    const [x1, a1] = SCRIM_STOPS[i];
    if (p <= x1) return a0 + ((p - x0) / (x1 - x0)) * (a1 - a0);
  }
  return SCRIM_STOPS[SCRIM_STOPS.length - 1][1];
}

/** Where the top of the name block sits on the scrim (0 to 1) for a hero of this height. */
export function identityTopPosition(heroHeight: number): number {
  return 1 - IDENTITY_MAX_HEIGHT / (heroHeight * SCRIM_HEIGHT_RATIO);
}
