# Internationalization & Localization Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Multi-language support and localization patterns  
> **Updated**: February 5, 2026

---

## Overview

This skill provides internationalization (i18n) and localization (l10n) patterns for React and React Native applications using i18next and related libraries.

---

## Setup

### React/React Native with i18next

```bash
pnpm add i18next react-i18next i18next-http-backend i18next-browser-languagedetector
```

### Configuration

```typescript
// i18n/config.ts
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import Backend from 'i18next-http-backend';

i18n
  .use(Backend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    fallbackLng: 'en',
    supportedLngs: ['en', 'tr', 'de', 'fr', 'es'],

    interpolation: {
      escapeValue: false, // React already escapes
    },

    backend: {
      loadPath: '/locales/{{lng}}/{{ns}}.json',
    },

    detection: {
      order: ['querystring', 'cookie', 'localStorage', 'navigator'],
      caches: ['cookie', 'localStorage'],
    },
  });

export default i18n;
```

---

## Translation Files

### Structure

```
public/
└── locales/
    ├── en/
    │   ├── common.json
    │   ├── auth.json
    │   └── profile.json
    ├── tr/
    │   ├── common.json
    │   ├── auth.json
    │   └── profile.json
    └── de/
        └── ...
```

### Translation Format

```json
// locales/en/auth.json
{
  "login": {
    "title": "Welcome Back",
    "email": "Email Address",
    "password": "Password",
    "submit": "Sign In",
    "forgotPassword": "Forgot Password?",
    "noAccount": "Don't have an account?",
    "signUp": "Sign Up"
  },
  "register": {
    "title": "Create Account",
    "email": "Email Address",
    "password": "Password",
    "confirmPassword": "Confirm Password",
    "submit": "Sign Up",
    "hasAccount": "Already have an account?",
    "signIn": "Sign In"
  },
  "errors": {
    "invalidCredentials": "Invalid email or password",
    "emailTaken": "This email is already registered",
    "weakPassword": "Password is too weak"
  }
}

// locales/tr/auth.json
{
  "login": {
    "title": "Tekrar Hoş Geldiniz",
    "email": "E-posta Adresi",
    "password": "Şifre",
    "submit": "Giriş Yap",
    "forgotPassword": "Şifrenizi mi unuttunuz?",
    "noAccount": "Hesabınız yok mu?",
    "signUp": "Kayıt Ol"
  }
}
```

---

## Usage Patterns

### useTranslation Hook

```tsx
import { useTranslation } from 'react-i18next';

function LoginScreen() {
  const { t } = useTranslation('auth');

  return (
    <View>
      <Text>{t('login.title')}</Text>
      <Input placeholder={t('login.email')} />
      <Input placeholder={t('login.password')} />
      <Button title={t('login.submit')} />
    </View>
  );
}
```

### Interpolation

```json
{
  "greeting": "Hello, {{name}}!",
  "itemCount": "You have {{count}} item",
  "itemCount_plural": "You have {{count}} items"
}
```

```tsx
const { t } = useTranslation();

// Simple interpolation
t('greeting', { name: 'Alice' }); // "Hello, Alice!"

// Pluralization
t('itemCount', { count: 1 }); // "You have 1 item"
t('itemCount', { count: 5 }); // "You have 5 items"
```

### Formatting

```json
{
  "price": "Price: {{value, currency(USD)}}",
  "date": "Date: {{value, datetime}}",
  "number": "Count: {{value, number}}"
}
```

```tsx
t('price', { value: 99.99 }); // "Price: $99.99"
t('date', { value: new Date() }); // "Date: 2/5/2026"
```

---

## Language Switching

### Language Selector Component

```tsx
import { useTranslation } from 'react-i18next';

const LANGUAGES = [
  { code: 'en', label: 'English', flag: '🇺🇸' },
  { code: 'tr', label: 'Türkçe', flag: '🇹🇷' },
  { code: 'de', label: 'Deutsch', flag: '🇩🇪' },
];

function LanguageSelector() {
  const { i18n } = useTranslation();

  return (
    <View>
      {LANGUAGES.map((lang) => (
        <TouchableOpacity key={lang.code} onPress={() => i18n.changeLanguage(lang.code)}>
          <Text>
            {lang.flag} {lang.label}
            {i18n.language === lang.code && ' ✓'}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}
```

---

## RTL Support

### RTL Languages

```typescript
const RTL_LANGUAGES = ['ar', 'he', 'fa'];

function isRTL(language: string): boolean {
  return RTL_LANGUAGES.includes(language);
}

// React Native
import { I18nManager } from 'react-native';

function setLanguage(lang: string) {
  i18n.changeLanguage(lang);
  I18nManager.forceRTL(isRTL(lang));
}
```

### RTL Styles

```tsx
import { StyleSheet, I18nManager } from 'react-native';

const styles = StyleSheet.create({
  container: {
    flexDirection: I18nManager.isRTL ? 'row-reverse' : 'row',
    textAlign: I18nManager.isRTL ? 'right' : 'left',
  },
});
```

---

## Date & Number Formatting

### Intl API

```typescript
// Number formatting
const formatNumber = (value: number, locale: string) => {
  return new Intl.NumberFormat(locale).format(value);
};

formatNumber(1234567.89, 'en-US'); // "1,234,567.89"
formatNumber(1234567.89, 'de-DE'); // "1.234.567,89"
formatNumber(1234567.89, 'tr-TR'); // "1.234.567,89"

// Date formatting
const formatDate = (date: Date, locale: string) => {
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
};

// Currency formatting
const formatCurrency = (value: number, locale: string, currency: string) => {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
  }).format(value);
};
```

---

## Backend i18n

### NestJS Integration

```typescript
// i18n.service.ts
@Injectable()
export class I18nService {
  private translations = new Map<string, Record<string, string>>();

  async getTranslation(key: string, lang: string, params?: object): string {
    const translations = this.translations.get(lang) || this.translations.get('en');
    let text = translations[key] || key;

    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        text = text.replace(`{{${k}}}`, String(v));
      });
    }

    return text;
  }
}

// Error response translation
throw new BadRequestException(await this.i18n.getTranslation('errors.invalidEmail', req.lang));
```

---

## Best Practices

### Key Naming Convention

```
namespace.section.item

auth.login.title
auth.login.submitButton
common.buttons.cancel
common.errors.network
profile.settings.language
```

### Translation Guidelines

- Keep translations short and contextual
- Use interpolation for dynamic values
- Provide context for translators
- Test with RTL languages
- Consider text expansion (German can be 30% longer)

---

## BeSync-Specific i18n

### Supported Languages (Phase 1)

1. English (en) - Primary
2. Turkish (tr) - Founder's language
3. German (de) - Initial European market

### Anti-Dopamine Translations

- Use calm, intentional language
- Avoid urgency words ("Now!", "Don't miss out!")
- Emphasize quality connections over quantity

---

## Quick Reference

| Hook | Usage |
|:-----|:------|
| `useTranslation('ns')` | Get translation function |
| `t('key')` | Translate string |
| `t('key', { name })` | With interpolation |
| `i18n.changeLanguage('tr')` | Switch language |

### Translation File Structure
```json
{
  "section": {
    "title": "Translated Title",
    "description": "With {{variable}} support"
  }
}
```
