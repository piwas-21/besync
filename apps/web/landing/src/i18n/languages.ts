// Supported languages
export const supportedLanguages = ['en', 'tr', 'nl', 'fr', 'de', 'es'] as const;
export type SupportedLanguage = typeof supportedLanguages[number];

// Language names for display
export const languageNames: Record<SupportedLanguage, string> = {
  en: 'English',
  tr: 'Türkçe',
  nl: 'Nederlands',
  fr: 'Français',
  de: 'Deutsch',
  es: 'Español',
};

// localStorage key under which the language detector remembers the visitor's choice
export const LANGUAGE_STORAGE_KEY = 'besync-language';

/**
 * Language detection. With `caches: ['localStorage']` the detector writes the language to
 * LANGUAGE_STORAGE_KEY on every change, so the picker does not need to store anything itself.
 */
export const languageDetection = {
  order: ['localStorage', 'querystring', 'navigator', 'htmlTag'],
  lookupQuerystring: 'lang',
  lookupLocalStorage: LANGUAGE_STORAGE_KEY,
  caches: ['localStorage'],
};
