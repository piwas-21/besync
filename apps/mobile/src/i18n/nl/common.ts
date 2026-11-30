import type { Translations } from '../types';
import type { common as en } from '../en/common';

export const common: Translations<typeof en> = {
  'common.cancel': 'Annuleren',
  'common.close': 'Sluiten',
  'common.ok': 'OK',
  'common.error': 'Fout',
  'common.tryAgain': 'Probeer het opnieuw.',
  'common.somethingWrong': 'Er ging iets mis',
  'common.retry': 'Opnieuw proberen',
  'common.success': 'Gelukt', // NL: owner check
  'common.delete': 'Verwijderen', // NL: owner check
  'common.brand': 'BeSync',
  'errorBoundary.body': 'Er is een onverwacht probleem opgetreden. Probeer het opnieuw.',
};
