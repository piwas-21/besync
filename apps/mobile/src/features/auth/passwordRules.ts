import type { TranslationKey } from '../../i18n';

export interface PasswordRule {
  key: 'length' | 'upper' | 'lower' | 'number';
  label: TranslationKey;
  met: boolean;
}

/** The register password rules, in the order they are shown. They match `registerSchema`. */
export function evaluatePassword(password: string): PasswordRule[] {
  return [
    { key: 'length', label: 'auth.password.rule.length', met: password.length >= 8 },
    { key: 'upper', label: 'auth.password.rule.upper', met: /[A-Z]/.test(password) },
    { key: 'lower', label: 'auth.password.rule.lower', met: /[a-z]/.test(password) },
    { key: 'number', label: 'auth.password.rule.number', met: /\d/.test(password) },
  ];
}
