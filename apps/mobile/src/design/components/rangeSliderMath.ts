/** Geometry of {@link RangeSlider}: thumb and track sizes, drag-to-value and the filled span. */

export const THUMB = 28;
export const THUMB_HIT = 48;
export const TRACK = 6;

/** Value for a drag: where the thumb started plus the finger's travel, snapped to the step and kept in range. */
export function valueFromDrag(start: number, dx: number, usable: number, min: number, max: number, step: number): number {
  if (usable <= 0) return start;
  const raw = start + (dx / usable) * (max - min);
  const snapped = Math.round(raw / step) * step;
  return Math.min(max, Math.max(min, snapped));
}

/**
 * Where the filled part of the track sits, in points from the track's left end. It always starts at
 * the lower bound: the left end of the track with one thumb, the lower thumb's centre with two.
 */
export function fillSpan(
  low: number,
  high: number,
  min: number,
  max: number,
  usable: number,
  singleThumb: boolean,
): { left: number; width: number } {
  const span = max - min || 1;
  const left = singleThumb ? 0 : ((low - min) / span) * usable;
  const right = ((high - min) / span) * usable;
  return { left, width: Math.max(0, right - left) };
}
