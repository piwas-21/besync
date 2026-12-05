import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import HttpBackend from 'i18next-http-backend';

import { supportedLanguages, languageDetection } from './languages';

export { supportedLanguages, languageNames, type SupportedLanguage } from './languages';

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
    detection: languageDetection,
    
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
