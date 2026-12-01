import { t } from '../../../i18n';
import type { HeightUnit } from '../../discover/filters/heightUnits';

/** One stop on the wheel: the height it saves (cm) and the words it shows. */
export interface HeightStop {
  /** Whole centimetres: what is saved. */
  cm: number;
  label: string;
}

export const CM_PER_INCH = 2.54;

export const cmToInches = (cm: number): number => Math.round(cm / CM_PER_INCH);
export const inchesToCm = (inches: number): number => Math.round(inches * CM_PER_INCH);

/** 67 inches as 5'7". */
export const formatFeetInches = (totalInches: number): string =>
  `${Math.floor(totalInches / 12)}'${totalInches % 12}"`;

/**
 * Every stop between `min` and `max` cm. Centimetres go in steps of 1. Feet and inches go in steps
 * of one inch, each saved as its nearest whole cm, and only those that stay inside the range.
 */
export function buildHeightScale(unit: HeightUnit, min: number, max: number): HeightStop[] {
  if (unit === 'cm') {
    return Array.from({ length: max - min + 1 }, (_, i) => ({ cm: min + i, label: String(min + i) }));
  }
  const stops: HeightStop[] = [];
  for (let inches = Math.ceil(min / CM_PER_INCH); inchesToCm(inches) <= max; inches += 1) {
    const cm = inchesToCm(inches);
    if (cm >= min) stops.push({ cm, label: formatFeetInches(inches) });
  }
  return stops;
}

/** Index of the stop closest to `cm` (the scale is sorted). */
export function nearestStop(stops: readonly HeightStop[], cm: number): number {
  let best = 0;
  for (let i = 1; i < stops.length; i += 1) {
    if (Math.abs(stops[i]!.cm - cm) < Math.abs(stops[best]!.cm - cm)) best = i;
  }
  return best;
}

/** The words a screen reader says for a stop. */
export const spokenHeight = (stop: HeightStop, unit: HeightUnit): string =>
  unit === 'cm' ? t('profileOptions.heightValue', { cm: stop.cm }) : stop.label;
