import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import HttpBackend from 'i18next-http-backend';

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

i18n
  .use(HttpBackend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    fallbackLng: 'en',
    supportedLngs: supportedLanguages,
    
    // Namespaces
    ns: ['common', 'landing', 'legal'],
    defaultNS: 'common',
    
    // Backend configuration for loading translations
    backend: {
      loadPath: '/locales/{{lng}}/{{ns}}.json',
    },
    
    // Detection configuration
    detection: {
      order: ['localStorage', 'querystring', 'navigator', 'htmlTag'],
      lookupQuerystring: 'lang',
      lookupLocalStorage: 'besync-language',
      caches: ['localStorage'],
    },
    
    // React specific options
    react: {
      useSuspense: true,
    },
    
    // Interpolation
    interpolation: {
      escapeValue: false, // React already escapes
    },
  });

export default i18n;
