import { getLocales } from 'expo-localization';
import { t } from '../../../i18n';

export type HeightUnit = 'cm' | 'ft';

/** Feet and inches for the device: the US and the UK say them, everyone else says centimetres. */
export function defaultHeightUnit(): HeightUnit {
  try {
    const system = getLocales()[0]?.measurementSystem;
    return system === 'us' || system === 'uk' ? 'ft' : 'cm';
  } catch {
    return 'cm';
  }
}

/** 178 cm as 5'10": rounded to the nearest inch. */
function feetAndInches(cm: number): { feet: number; inches: number } {
  const total = Math.round(cm / 2.54);
  return { feet: Math.floor(total / 12), inches: total % 12 };
}

/**
 * A height in the chosen unit. `withUnit` adds "cm" (feet and inches carry their own marks), so a
 * range can read "165–185 cm" or 5'5"–6'1".
 */
export function formatHeightValue(cm: number, unit: HeightUnit, withUnit = true): string {
  if (unit === 'ft') {
    const { feet, inches } = feetAndInches(cm);
    return `${feet}'${inches}"`;
  }
  return withUnit ? t('discover.filters.heightCm', { cm }) : String(cm);
}
