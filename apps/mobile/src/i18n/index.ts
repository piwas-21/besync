/**
 * Typed dictionary i18n (T-076): English is the source of truth, Dutch must have exactly the same
 * keys (tsc fails otherwise). No provider: the language follows the device, and iOS restarts the
 * app (Android recreates the activity) when it changes, so the locale is resolved once.
 */
import { getLocales } from 'expo-localization';
import type { CoachLocale } from '../features/coach/types';
import { en, nl, type Dictionary } from './dictionary';
import type { Entry } from './types';

type PluralKey = { [K in keyof Dictionary]: Dictionary[K] extends string ? never : K }[keyof Dictionary];
/** A key whose value is plain text (use `t`). */
export type TranslationKey = Exclude<keyof Dictionary, PluralKey>;
/** A key whose value is a {one, other} pair (use `tp`). */
export type { PluralKey };

export type TranslationParams = Readonly<Record<string, string | number>>;

const TABLES: Readonly<Record<CoachLocale, Readonly<Record<string, Entry>>>> = { en, nl };

let resolved: CoachLocale | null = null;

function detectLocale(): CoachLocale {
  try {
    return getLocales()[0]?.languageCode === 'nl' ? 'nl' : 'en';
  } catch {
    return 'en';
  }
}

/** The app language: Dutch on a Dutch device, English for everything else. Resolved once. */
export function getLocale(): CoachLocale {
  if (resolved === null) resolved = detectLocale();
  return resolved;
}

/** Pins the locale (or, with null, resolves it from the device again on the next call). Tests only. */
export function setLocaleForTests(locale: CoachLocale | null): void {
  resolved = locale;
}

function interpolate(text: string, params?: TranslationParams): string {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole));
}

/** Text for a key with `{name}` placeholders filled from params. An unknown key (never by type) returns the key. */
export function t(key: TranslationKey, params?: TranslationParams): string {
  const entry = TABLES[getLocale()][key];
  return typeof entry === 'string' ? interpolate(entry, params) : key;
}

/** Plural text: `one` when count is 1, `other` otherwise (EN and NL share the rule). `{count}` is filled in. */
export function tp(key: PluralKey, count: number, params?: TranslationParams): string {
  const entry = TABLES[getLocale()][key];
  if (typeof entry === 'string' || entry === undefined) return key;
  return interpolate(count === 1 ? entry.one : entry.other, { ...params, count });
}

const DATE_LOCALE: Readonly<Record<CoachLocale, string>> = { en: 'en-US', nl: 'nl-NL' };

/** A date in the app language (not the device region format): 11/1/2026 in EN, 1-11-2026 in NL; pass Intl options for another style. */
export function formatDate(value: string | number | Date, options?: Intl.DateTimeFormatOptions): string {
  return new Date(value).toLocaleDateString(DATE_LOCALE[getLocale()], options);
}
