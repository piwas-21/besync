import type { Translations } from '../types';
import type { pause as en } from '../en/pause';

export const pause: Translations<typeof en> = {
  'pause.title': 'Verberg mijn profiel',
  'pause.body': 'Nieuwe mensen zien je niet. Je chats blijven open.',
  'pause.state.on': 'Je profiel is verborgen voor nieuwe mensen.',
  'pause.state.off': 'Je profiel is zichtbaar voor nieuwe mensen.',
  'pause.checkingLabel': 'Controleren of je profiel verborgen is',
  'pause.unknown': 'We kunnen dit nu niet controleren.',
  'pause.retry': 'Probeer opnieuw',
  'pause.failed': 'Wijzigen is niet gelukt. Probeer het opnieuw.',
  'pause.notice.text': 'Je profiel is gepauzeerd — hervat om te liken',
  'pause.notice.resume': 'Hervatten',
  'pause.notice.dismiss': 'Niet nu',
  'pause.notice.resumed': 'Je profiel is weer zichtbaar. Je kunt nu liken.',
};
