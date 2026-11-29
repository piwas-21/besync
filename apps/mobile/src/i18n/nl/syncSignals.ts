import type { Translations } from '../types';
import type { syncSignals as en } from '../en/syncSignals';

export const syncSignals: Translations<typeof en> = {
  'syncSignals.loading': 'Sync Signals laden',
  'syncSignals.loadFailed': 'Sync Signals laden is mislukt',
  'syncSignals.retry': 'Opnieuw proberen',
  'syncSignals.someone': 'Iemand',
  'syncSignals.viewProfile': 'Profiel van {name} bekijken',
  'syncSignals.emptyTitle': 'Nog geen Sync Signals',
  'syncSignals.emptyBody': 'Als iemand je er een stuurt, verschijnt die hier.',
};
