import type { Translations } from '../types';
import type { safety as en } from '../en/safety';

export const safety: Translations<typeof en> = {
  'safety.block.title': 'Gebruiker blokkeren',
  'safety.block.message':
    'Wil je {name} blokkeren? Diegene kan je profiel niet meer zien en geen contact meer opnemen. Je kunt de blokkade opheffen in Instellingen.',
  'safety.block.confirm': 'Blokkeren',
  'safety.block.failed': 'Blokkeren is niet gelukt. Probeer het opnieuw.',
  'safety.unknownUser': 'Deze gebruiker kon niet worden herkend. Probeer het later opnieuw.',
  'safety.sheet.intro':
    'Melden stuurt dit profiel naar onze moderators. Blokkeren zorgt dat diegene je profiel niet meer ziet en geen contact kan opnemen.',
  'safety.sheet.report': 'Melden',
  'safety.sheet.reportLabel': '{name} melden',
  'safety.sheet.block': 'Blokkeren',
  'safety.sheet.blockLabel': '{name} blokkeren',
};
