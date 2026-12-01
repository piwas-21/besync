/**
 * The scrim under the name on the hero photo (spec section 3, check 5): white text keeps 4.5:1 over
 * any photo, even a white one, at any font scale. The scrim is sized from the measured name block,
 * not from a guess: it is at least 40 points taller than the block, and its opacity has reached
 * the floor by the top edge of the block.
 */

/** Share of the hero the scrim covers at the least, measured from the bottom edge. */
export const SCRIM_HEIGHT_RATIO = 0.62;

/** Extra scrim above the top of the name block, so the fade starts clear of the first line. */
export const SCRIM_TOP_PAD = 40;

/** Opacity at the top edge of the name block: enough for 4.5:1 for white text over a white photo. */
export const SCRIM_FLOOR = 0.65;

/** Opacity at the bottom edge of the photo. */
export const SCRIM_BOTTOM = 0.92;

/** The name block's height until it has been measured (name, badges and the bottom gutter, normal font scale). */
export const IDENTITY_ESTIMATE = 160;

/** The scrim's height in points for this hero and name block. */
export function scrimHeight(heroHeight: number, blockHeight: number): number {
  return Math.max(Math.round(heroHeight * SCRIM_HEIGHT_RATIO), Math.ceil(blockHeight) + SCRIM_TOP_PAD);
}

/** Gradient stops, top (0) to bottom (1): [offset, opacity]. */
export function scrimStops(heroHeight: number, blockHeight: number): Array<readonly [number, number]> {
  const total = scrimHeight(heroHeight, blockHeight);
  const blockTop = 1 - Math.ceil(blockHeight) / total;
  return [
    [0, 0],
    [blockTop, SCRIM_FLOOR],
    [1, SCRIM_BOTTOM],
  ];
}

/** Scrim opacity at a position 0 (top of the scrim) to 1 (bottom edge). */
export function scrimOpacityAt(stops: ReadonlyArray<readonly [number, number]>, position: number): number {
  const p = Math.min(1, Math.max(0, position));
  for (let i = 1; i < stops.length; i += 1) {
    const [x0, a0] = stops[i - 1];
    const [x1, a1] = stops[i];
    if (p <= x1) return x1 === x0 ? a1 : a0 + ((p - x0) / (x1 - x0)) * (a1 - a0);
  }
  return stops[stops.length - 1][1];
}
