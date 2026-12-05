import type { Translations } from '../types';
import type { common as en } from '../en/common';

export const common: Translations<typeof en> = {
  'common.cancel': 'Annuleren',
  'common.close': 'Sluiten',
  'common.somethingWrong': 'Er ging iets mis',
  'common.retry': 'Opnieuw proberen',
  'common.goToDiscover': 'Naar Ontdekken',
  'common.offline.title': 'Je bent offline',
  'common.offline.body': 'Controleer je verbinding en probeer het opnieuw.',
  'common.brand': 'BeSync',
  'errorBoundary.body': 'Er is een onverwacht probleem opgetreden. Probeer het opnieuw.',
};
