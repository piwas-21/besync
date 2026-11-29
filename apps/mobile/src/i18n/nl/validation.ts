import type { Translations } from '../types';
import type { validation as en } from '../en/validation';

export const validation: Translations<typeof en> = {
  'validation.email.required': 'E-mailadres is verplicht',
  'validation.email.invalid': 'Vul een geldig e-mailadres in',
  'validation.password.required': 'Wachtwoord is verplicht',
  'validation.password.min': 'Wachtwoord moet minimaal 8 tekens bevatten',
  'validation.password.complexity': 'Wachtwoord moet een hoofdletter, een kleine letter en een cijfer bevatten',
  'validation.confirm.required': 'Bevestig je wachtwoord',
  'validation.confirm.mismatch': 'De wachtwoorden komen niet overeen',
};
