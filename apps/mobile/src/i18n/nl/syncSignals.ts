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
  'syncSignals.match': 'Match met {name}',
  'syncSignals.gone': 'Dit Sync Signal is niet meer beschikbaar',
  'syncSignals.paused': 'Je profiel is gepauzeerd. Hervat het in Instellingen om te matchen.',
  'syncSignals.failed': 'Matchen is niet gelukt. Probeer het opnieuw.',
  'syncSignals.onPhoto': 'Sync Signal op je foto',
  'syncSignals.onAnswer': 'Sync Signal op je antwoord',
  'syncSignals.onProfile': 'Sync Signal op je profiel',
  'syncSignals.today': 'Vandaag',
  'syncSignals.yesterday': 'Gisteren',
  'syncSignals.later': 'Later',
};
