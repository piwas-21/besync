import type { Translations } from '../types';
import type { safety as en } from '../en/safety';

export const safety: Translations<typeof en> = {
  'safety.block.title': 'Gebruiker blokkeren',
  'safety.block.message':
    'Wil je {name} blokkeren? Die persoon ziet je niet meer en jullie chat stopt. Je kunt de blokkade opheffen in Instellingen.', // NL: owner check
  'safety.block.confirm': 'Blokkeren',
  'safety.block.failed': 'Blokkeren is niet gelukt. Probeer het opnieuw.',
  'safety.unknownUser': 'Deze gebruiker kon niet worden herkend. Probeer het later opnieuw.',
  'safety.sheet.intro':
    'Melden geeft dit profiel door aan onze moderators. Melden of blokkeren verbergt die persoon voor jou en beëindigt elke chat met die persoon.', // NL: owner check
  'safety.sheet.report': 'Melden',
  'safety.sheet.reportLabel': '{name} melden',
  'safety.sheet.block': 'Blokkeren',
  'safety.sheet.blockLabel': '{name} blokkeren',
  'safety.end.reportBody': 'Geef dit profiel door aan onze moderators. Die persoon wordt ook voor jou verborgen en elke chat stopt.', // NL: owner check
  'safety.end.blockBody': 'Die persoon ziet je niet meer en elke chat stopt. Je kunt de blokkade opheffen in Instellingen.', // NL: owner check
};
