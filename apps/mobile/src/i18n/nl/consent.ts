import type { Translations } from '../types';
import type { consent as en } from '../en/consent';

export const consent: Translations<typeof en> = {
  'consent.title': 'Help je mee BeSync te verbeteren?',
  'consent.body': 'Anonieme gebruiksstatistieken. Staat standaard uit.',
  'consent.allow': 'Toestaan',
  'consent.allowA11y': 'Anonieme gebruiksstatistieken toestaan',
  'consent.decline': 'Nee, bedankt',
};
